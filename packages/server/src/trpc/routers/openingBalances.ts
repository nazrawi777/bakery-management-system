import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNotNull, isNull } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { convertBakeryQuantity, UnitConversionError } from '@puntovivo/shared/units';
import { router } from '../init.js';
import { tenantProcedure } from '../middleware/tenant.js';
import { adminProcedure, createRoleGuard } from '../middleware/roles.js';
import { ensureUserSiteAccess } from '../middleware/tenantSite.js';
import {
  inventoryBalances,
  inventoryMovements,
  itemUnitPackages,
  openingBalanceCorrections,
  openingBalanceLines,
  openingBalanceSessions,
  products,
  sites,
  unitConversionSnapshots,
} from '../../db/schema.js';
import { applyInventoryBalanceDelta } from '../../services/inventory-balances/apply-delta.js';
import { writeAuditLog } from '../../services/audit-logs.js';
import type { DatabaseInstance } from '../../db/index.js';
import type { UserRole } from '@puntovivo/shared/roles';
import {
  approveOpeningInput,
  correctOpeningInput,
  createOpeningPlanInput,
  listOpeningBalancesInput,
  saveOpeningDraftInput,
} from '../schemas/openingBalances.js';

const counterProcedure = tenantProcedure.use(
  createRoleGuard(
    ['admin', 'factory_staff', 'cashier'],
    'Only the owner or assigned count staff can update opening balances'
  )
);

async function getSession(
  db: Parameters<typeof ensureUserSiteAccess>[0],
  tenantId: string,
  id: string
) {
  const session = await db
    .select()
    .from(openingBalanceSessions)
    .where(and(eq(openingBalanceSessions.id, id), eq(openingBalanceSessions.tenantId, tenantId)))
    .get();
  if (!session) throw new TRPCError({ code: 'NOT_FOUND', message: 'Opening balance not found' });
  return session;
}

async function assertCounterSite(
  ctx: { db: DatabaseInstance; tenantId: string; userId: string; role: UserRole },
  siteId: string
) {
  await ensureUserSiteAccess(ctx.db, {
    tenantId: ctx.tenantId,
    userId: ctx.userId,
    role: ctx.role,
    siteId,
  });
  const site = await ctx.db
    .select({ siteType: sites.siteType })
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.tenantId, ctx.tenantId)))
    .get();
  if (ctx.role === 'factory_staff' && site?.siteType !== 'factory') {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Factory staff can count only Main stock' });
  }
  if (ctx.role === 'cashier' && site?.siteType !== 'shop') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'Cashiers can count only assigned shop stock and cash',
    });
  }
}

async function convertCountLine(
  db: Parameters<typeof ensureUserSiteAccess>[0],
  tenantId: string,
  line: {
    productId: string;
    supplierId?: string | null | undefined;
    quantity: number;
    unit: string;
  }
) {
  let packageRow: typeof itemUnitPackages.$inferSelect | undefined;
  if (line.unit === 'bag') {
    if (line.supplierId) {
      packageRow = await db
        .select()
        .from(itemUnitPackages)
        .where(
          and(
            eq(itemUnitPackages.tenantId, tenantId),
            eq(itemUnitPackages.productId, line.productId),
            eq(itemUnitPackages.supplierId, line.supplierId),
            eq(itemUnitPackages.isActive, true)
          )
        )
        .orderBy(desc(itemUnitPackages.effectiveFrom))
        .get();
    }
    if (!packageRow) {
      packageRow = await db
        .select()
        .from(itemUnitPackages)
        .where(
          and(
            eq(itemUnitPackages.tenantId, tenantId),
            eq(itemUnitPackages.productId, line.productId),
            isNull(itemUnitPackages.supplierId),
            eq(itemUnitPackages.isActive, true)
          )
        )
        .orderBy(desc(itemUnitPackages.effectiveFrom))
        .get();
    }
    if (!packageRow && !line.supplierId) {
      const supplierPackages = await db
        .select()
        .from(itemUnitPackages)
        .where(
          and(
            eq(itemUnitPackages.tenantId, tenantId),
            eq(itemUnitPackages.productId, line.productId),
            isNotNull(itemUnitPackages.supplierId),
            eq(itemUnitPackages.isActive, true)
          )
        )
        .orderBy(desc(itemUnitPackages.effectiveFrom))
        .all();
      const supplierIds = new Set(supplierPackages.map(packageOption => packageOption.supplierId));
      if (supplierIds.size === 1) packageRow = supplierPackages[0];
      if (supplierIds.size > 1) {
        throw new TRPCError({
          code: 'BAD_REQUEST',
          message: 'Select a supplier because this item has different active bag sizes by supplier',
        });
      }
    }
    if (!packageRow)
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'No active package size is configured for this item and supplier',
      });
  }
  try {
    const snapshot = convertBakeryQuantity(
      line.quantity,
      line.unit,
      undefined,
      packageRow
        ? {
            packageSize: packageRow.packageSize,
            packageUnit: packageRow.packageUnit,
            densityGramsPerMl: packageRow.densityGramsPerMl,
            densityApproved: packageRow.densityApproved,
          }
        : {}
    );
    return {
      ...snapshot,
      packageId: packageRow?.id ?? null,
      supplierId: packageRow?.supplierId ?? line.supplierId ?? null,
    };
  } catch (error) {
    if (error instanceof UnitConversionError)
      throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
    throw error;
  }
}

export const openingBalancesRouter = router({
  createPlan: adminProcedure.input(createOpeningPlanInput).mutation(async ({ ctx, input }) => {
    const activeSites = await ctx.db
      .select({ id: sites.id })
      .from(sites)
      .where(and(eq(sites.tenantId, ctx.tenantId), eq(sites.isActive, true)))
      .all();
    const now = new Date().toISOString();
    return ctx.db.transaction(
      tx => {
        const created = [];
        for (const site of activeSites) {
          const existing = tx
            .select()
            .from(openingBalanceSessions)
            .where(
              and(
                eq(openingBalanceSessions.tenantId, ctx.tenantId),
                eq(openingBalanceSessions.siteId, site.id),
                eq(openingBalanceSessions.businessDate, input.businessDate)
              )
            )
            .get();
          if (existing) {
            created.push(existing);
            continue;
          }
          const row = {
            id: nanoid(),
            tenantId: ctx.tenantId,
            siteId: site.id,
            businessDate: input.businessDate,
            openingCashAmount: 0,
            status: 'draft' as const,
            countedBy: null,
            approvedBy: null,
            approvedAt: null,
            createdBy: ctx.user!.id,
            createdAt: now,
            updatedAt: now,
          };
          tx.insert(openingBalanceSessions).values(row).run();
          created.push(row);
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId: ctx.user!.id,
            action: 'opening_balance.create',
            resourceType: 'opening_balance_session',
            resourceId: row.id,
            before: null,
            after: row,
          });
        }
        return { items: created };
      },
      { behavior: 'immediate' }
    );
  }),

  list: tenantProcedure
    .use(
      createRoleGuard(
        ['admin', 'factory_staff', 'cashier'],
        'Opening balances are restricted to the owner and count staff'
      )
    )
    .input(listOpeningBalancesInput)
    .query(async ({ ctx, input }) => {
      const conditions = [eq(openingBalanceSessions.tenantId, ctx.tenantId)];
      if (input.businessDate)
        conditions.push(eq(openingBalanceSessions.businessDate, input.businessDate));
      if (ctx.user!.role !== 'admin') {
        if (!ctx.siteId) return { items: [] };
        await assertCounterSite(
          { db: ctx.db, tenantId: ctx.tenantId, userId: ctx.user!.id, role: ctx.user!.role },
          ctx.siteId
        );
        conditions.push(eq(openingBalanceSessions.siteId, ctx.siteId));
      }
      const sessions = await ctx.db
        .select()
        .from(openingBalanceSessions)
        .where(and(...conditions))
        .orderBy(desc(openingBalanceSessions.businessDate))
        .all();
      const items = [];
      for (const session of sessions) {
        const site = await ctx.db
          .select({ name: sites.name, siteType: sites.siteType })
          .from(sites)
          .where(eq(sites.id, session.siteId))
          .get();
        const lines = await ctx.db
          .select({ line: openingBalanceLines, productName: products.name })
          .from(openingBalanceLines)
          .innerJoin(products, eq(products.id, openingBalanceLines.productId))
          .where(
            and(
              eq(openingBalanceLines.tenantId, ctx.tenantId),
              eq(openingBalanceLines.sessionId, session.id)
            )
          )
          .all();
        const corrections = await ctx.db
          .select()
          .from(openingBalanceCorrections)
          .where(
            and(
              eq(openingBalanceCorrections.tenantId, ctx.tenantId),
              eq(openingBalanceCorrections.sessionId, session.id)
            )
          )
          .all();
        items.push({
          ...session,
          siteName: site?.name ?? '',
          siteType: site?.siteType ?? null,
          lines: lines.map(({ line, productName }) => ({ ...line, productName })),
          corrections,
        });
      }
      return { items };
    }),

  saveDraft: counterProcedure.input(saveOpeningDraftInput).mutation(async ({ ctx, input }) => {
    const session = await getSession(ctx.db, ctx.tenantId, input.sessionId);
    await assertCounterSite(
      { db: ctx.db, tenantId: ctx.tenantId, userId: ctx.user!.id, role: ctx.user!.role },
      session.siteId
    );
    if (session.status !== 'draft')
      throw new TRPCError({
        code: 'CONFLICT',
        message:
          'Approved opening balances cannot be entered again; use a correction with a reason',
      });
    if (new Set(input.lines.map(line => line.productId)).size !== input.lines.length)
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Each item can be counted only once per location',
      });
    const now = new Date().toISOString();
    const normalized: (typeof openingBalanceLines.$inferInsert)[] = [];
    for (const line of input.lines) {
      const product = await ctx.db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, line.productId), eq(products.tenantId, ctx.tenantId)))
        .get();
      if (!product) throw new TRPCError({ code: 'NOT_FOUND', message: 'Counted item not found' });
      const converted = await convertCountLine(ctx.db, ctx.tenantId, line);
      normalized.push({
        id: nanoid(),
        tenantId: ctx.tenantId,
        sessionId: session.id,
        productId: line.productId,
        supplierId: converted.supplierId,
        packageId: converted.packageId,
        enteredQuantity: converted.enteredQuantity,
        enteredUnit: converted.enteredUnit,
        baseQuantity: converted.baseQuantity,
        baseUnit: converted.baseUnit,
        factorUsed: converted.factorUsed,
        packageSizeUsed: converted.packageSizeUsed,
        packageUnitUsed: converted.packageUnitUsed,
        densityGramsPerMlUsed: converted.densityGramsPerMlUsed,
        createdAt: now,
      });
    }
    return ctx.db.transaction(
      tx => {
        const current = tx
          .select({ status: openingBalanceSessions.status })
          .from(openingBalanceSessions)
          .where(
            and(
              eq(openingBalanceSessions.tenantId, ctx.tenantId),
              eq(openingBalanceSessions.id, session.id)
            )
          )
          .get();
        if (current?.status !== 'draft') {
          throw new TRPCError({
            code: 'CONFLICT',
            message:
              'Approved opening balances cannot be entered again; use a correction with a reason',
          });
        }
        tx.delete(openingBalanceLines)
          .where(
            and(
              eq(openingBalanceLines.tenantId, ctx.tenantId),
              eq(openingBalanceLines.sessionId, session.id)
            )
          )
          .run();
        const linesWithStockBaseline = normalized.map(line => {
          const balance = tx
            .select({ onHand: inventoryBalances.onHand })
            .from(inventoryBalances)
            .where(
              and(
                eq(inventoryBalances.tenantId, ctx.tenantId),
                eq(inventoryBalances.siteId, session.siteId),
                eq(inventoryBalances.productId, line.productId)
              )
            )
            .get();
          return { ...line, stockAtCount: balance?.onHand ?? 0 };
        });
        if (linesWithStockBaseline.length)
          tx.insert(openingBalanceLines).values(linesWithStockBaseline).run();
        tx.update(openingBalanceSessions)
          .set({
            openingCashAmount: input.openingCashAmount,
            countedBy: ctx.user!.id,
            updatedAt: now,
          })
          .where(
            and(
              eq(openingBalanceSessions.tenantId, ctx.tenantId),
              eq(openingBalanceSessions.id, session.id)
            )
          )
          .run();
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'opening_balance.save',
          resourceType: 'opening_balance_session',
          resourceId: session.id,
          before: { openingCashAmount: session.openingCashAmount },
          after: { openingCashAmount: input.openingCashAmount, lineCount: normalized.length },
        });
        return { success: true, lineCount: normalized.length };
      },
      { behavior: 'immediate' }
    );
  }),

  approve: adminProcedure.input(approveOpeningInput).mutation(async ({ ctx, input }) => {
    const session = await getSession(ctx.db, ctx.tenantId, input.sessionId);
    if (session.status !== 'draft')
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Opening balance has already been approved',
      });
    const lines = await ctx.db
      .select()
      .from(openingBalanceLines)
      .where(
        and(
          eq(openingBalanceLines.tenantId, ctx.tenantId),
          eq(openingBalanceLines.sessionId, session.id)
        )
      )
      .all();
    const now = new Date().toISOString();
    return ctx.db.transaction(
      tx => {
        const current = tx
          .select({ status: openingBalanceSessions.status })
          .from(openingBalanceSessions)
          .where(
            and(
              eq(openingBalanceSessions.id, session.id),
              eq(openingBalanceSessions.tenantId, ctx.tenantId)
            )
          )
          .get();
        if (current?.status !== 'draft')
          throw new TRPCError({
            code: 'CONFLICT',
            message: 'Opening balance has already been approved',
          });
        for (const line of lines) {
          const before = tx
            .select({ onHand: inventoryBalances.onHand })
            .from(inventoryBalances)
            .where(
              and(
                eq(inventoryBalances.tenantId, ctx.tenantId),
                eq(inventoryBalances.siteId, session.siteId),
                eq(inventoryBalances.productId, line.productId)
              )
            )
            .get();
          const previousStock = before?.onHand ?? 0;
          const postCountMovement = previousStock - (line.stockAtCount ?? previousStock);
          const countedPlusMovements = line.baseQuantity + postCountMovement;
          const openingDelta = countedPlusMovements - previousStock;
          const nextStock =
            applyInventoryBalanceDelta(tx, {
              tenantId: ctx.tenantId,
              siteId: session.siteId,
              productId: line.productId,
              delta: openingDelta,
              initialOnHandIfMissing: 0,
              now,
            }) ?? previousStock;
          if (openingDelta !== 0) {
            tx.insert(inventoryMovements)
              .values({
                id: nanoid(),
                tenantId: ctx.tenantId,
                productId: line.productId,
                siteId: session.siteId,
                type: 'adjustment',
                quantity: openingDelta,
                previousStock,
                newStock: nextStock,
                reference: `opening:${session.id}`,
                notes: `Opening stock ${session.businessDate}`,
                createdBy: ctx.user!.id,
                createdAt: now,
              })
              .run();
          }
          tx.insert(unitConversionSnapshots)
            .values({
              id: nanoid(),
              tenantId: ctx.tenantId,
              referenceType: 'opening_stock',
              referenceId: line.id,
              productId: line.productId,
              supplierId: line.supplierId,
              packageId: line.packageId,
              enteredQuantity: line.enteredQuantity,
              enteredUnit: line.enteredUnit,
              baseQuantity: line.baseQuantity,
              baseUnit: line.baseUnit,
              factorUsed: line.factorUsed,
              packageSizeUsed: line.packageSizeUsed,
              packageUnitUsed: line.packageUnitUsed,
              densityGramsPerMlUsed: line.densityGramsPerMlUsed,
              createdBy: ctx.user!.id,
              createdAt: now,
            })
            .run();
        }
        tx.update(openingBalanceSessions)
          .set({ status: 'approved', approvedBy: ctx.user!.id, approvedAt: now, updatedAt: now })
          .where(
            and(
              eq(openingBalanceSessions.id, session.id),
              eq(openingBalanceSessions.tenantId, ctx.tenantId)
            )
          )
          .run();
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'opening_balance.approve',
          resourceType: 'opening_balance_session',
          resourceId: session.id,
          before: session,
          after: {
            status: 'approved',
            approvedBy: ctx.user!.id,
            approvedAt: now,
            lineCount: lines.length,
          },
        });
        return { success: true, approvedAt: now };
      },
      { behavior: 'immediate' }
    );
  }),

  correct: adminProcedure.input(correctOpeningInput).mutation(async ({ ctx, input }) => {
    const session = await getSession(ctx.db, ctx.tenantId, input.sessionId);
    if (session.status !== 'approved')
      throw new TRPCError({
        code: 'CONFLICT',
        message: 'Only an approved opening balance can be corrected',
      });
    const now = new Date().toISOString();
    return ctx.db.transaction(
      tx => {
        let previousAmount: number;
        if (input.correctionType === 'cash') {
          previousAmount = session.openingCashAmount;
          tx.update(openingBalanceSessions)
            .set({ openingCashAmount: input.correctedAmount, updatedAt: now })
            .where(
              and(
                eq(openingBalanceSessions.id, session.id),
                eq(openingBalanceSessions.tenantId, ctx.tenantId)
              )
            )
            .run();
        } else {
          const line = tx
            .select()
            .from(openingBalanceLines)
            .where(
              and(
                eq(openingBalanceLines.tenantId, ctx.tenantId),
                eq(openingBalanceLines.sessionId, session.id),
                eq(openingBalanceLines.productId, input.productId)
              )
            )
            .get();
          if (!line)
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Opening stock item not found' });
          previousAmount = line.baseQuantity;
          const delta = input.correctedAmount - previousAmount;
          const balance = tx
            .select({ onHand: inventoryBalances.onHand })
            .from(inventoryBalances)
            .where(
              and(
                eq(inventoryBalances.tenantId, ctx.tenantId),
                eq(inventoryBalances.siteId, session.siteId),
                eq(inventoryBalances.productId, input.productId)
              )
            )
            .get();
          const previousStock = balance?.onHand ?? 0;
          const nextStock =
            applyInventoryBalanceDelta(tx, {
              tenantId: ctx.tenantId,
              siteId: session.siteId,
              productId: input.productId,
              delta,
              now,
            }) ?? previousStock;
          if (delta !== 0)
            tx.insert(inventoryMovements)
              .values({
                id: nanoid(),
                tenantId: ctx.tenantId,
                productId: input.productId,
                siteId: session.siteId,
                type: 'adjustment',
                quantity: delta,
                previousStock,
                newStock: nextStock,
                reference: `opening-correction:${session.id}`,
                notes: input.reason,
                createdBy: ctx.user!.id,
                createdAt: now,
              })
              .run();
          tx.update(openingBalanceLines)
            .set({ baseQuantity: input.correctedAmount, createdAt: line.createdAt })
            .where(eq(openingBalanceLines.id, line.id))
            .run();
        }
        const id = nanoid();
        tx.insert(openingBalanceCorrections)
          .values({
            id,
            tenantId: ctx.tenantId,
            sessionId: session.id,
            productId: input.correctionType === 'stock' ? input.productId : null,
            correctionType: input.correctionType,
            previousAmount,
            correctedAmount: input.correctedAmount,
            reason: input.reason,
            correctedBy: ctx.user!.id,
            correctedAt: now,
          })
          .run();
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'opening_balance.correct',
          resourceType: 'opening_balance_session',
          resourceId: session.id,
          before: { correctionType: input.correctionType, previousAmount },
          after: {
            correctionType: input.correctionType,
            correctedAmount: input.correctedAmount,
            reason: input.reason,
          },
        });
        return { success: true, id };
      },
      { behavior: 'immediate' }
    );
  }),
});
