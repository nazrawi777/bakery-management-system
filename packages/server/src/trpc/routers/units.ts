/**
 * Units tRPC Router
 *
 * CRUD and search operations for measurement units with tenant isolation.
 *
 * Procedures:
 * - units.list
 * - units.getById
 * - units.create
 * - units.update
 * - units.delete
 * - units.search
 *
 * @module trpc/routers/units
 */

import { TRPCError } from '@trpc/server';
import { and, desc, eq, isNull, like, or } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import {
  convertBakeryQuantity,
  normalizeBakeryUnit,
  UnitConversionError,
} from '@puntovivo/shared/units';
import { router } from '../init.js';
import { tenantProcedure } from '../middleware/tenant.js';
import { adminProcedure, createRoleGuard } from '../middleware/roles.js';
import { itemUnitPackages, products, providers, unitConversionSnapshots, units } from '../../db/schema.js';
import { enqueueSyncInTransaction } from '../../services/sync/enqueue.js';
import { writeAuditLog } from '../../services/audit-logs.js';
import { lookupUnitStandard } from '../../services/units/unit-standards.js';
import { throwServerError } from '../../lib/errorCodes.js';
import { paginatedList } from '../lib/paginatedList.js';
import {
  convertUnitInput,
  createUnitInput,
  deleteUnitInput,
  getUnitInput,
  listUnitPackagesInput,
  listUnitsInput,
  recordConversionSnapshotInput,
  saveUnitPackageInput,
  searchUnitsInput,
  updateUnitInput,
} from '../schemas/units.js';

const operationalUnitWriteProcedure = tenantProcedure.use(
  createRoleGuard(
    ['admin', 'manager', 'factory_staff', 'cashier'],
    'Accountants and viewers cannot record unit conversion snapshots'
  )
);

function rethrowUnitAbbreviationConflict(error: unknown, abbreviation: string): never {
  if (
    error instanceof Error &&
    /UNIQUE constraint failed: units\.tenant_id, units\.abbreviation/i.test(error.message)
  ) {
    throwServerError({
      trpcCode: 'CONFLICT',
      errorCode: 'UNIT_ABBREVIATION_CONFLICT',
      message: 'A unit with this abbreviation already exists',
      details: { abbreviation },
    });
  }
  throw error;
}

function unitAuditSnapshot(row: typeof units.$inferSelect) {
  return {
    name: row.name,
    abbreviation: row.abbreviation,
    dimension: row.dimension,
    standardCode: row.standardCode,
    referenceFactor: row.referenceFactor,
    isActive: row.isActive,
  };
}

export const unitsRouter = router({
  list: tenantProcedure.input(listUnitsInput).query(async ({ ctx, input }) => {
    const { page, perPage, search, isActive } = input;

    const conditions = [eq(units.tenantId, ctx.tenantId)];
    if (search) {
      conditions.push(
        or(like(units.name, `%${search}%`), like(units.abbreviation, `%${search}%`))!
      );
    }
    if (isActive !== undefined) {
      conditions.push(eq(units.isActive, isActive));
    }

    // A-22 — one predicate feeds both the page and the count.
    return paginatedList({ db: ctx.db, table: units, where: and(...conditions), page, perPage });
  }),

  getById: tenantProcedure.input(getUnitInput).query(async ({ ctx, input }) => {
    const unit = await ctx.db
      .select()
      .from(units)
      .where(and(eq(units.id, input.id), eq(units.tenantId, ctx.tenantId)))
      .get();

    if (!unit) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit not found' });
    }

    return unit;
  }),

  create: adminProcedure.input(createUnitInput).mutation(async ({ ctx, input }) => {
    const now = new Date().toISOString();
    const id = nanoid();

    // Backfill dimension / standard code / reference factor from the
    // standards catalog when the operator did not supply them, so a plain
    // "KG" create still lands fiscal-ready. Explicit input always wins.
    const standard = lookupUnitStandard(input.abbreviation);
    const dimension = input.dimension ?? standard?.dimension ?? null;
    const standardCode = input.standardCode ?? standard?.standardCode ?? null;
    const referenceFactor = input.referenceFactor ?? standard?.referenceFactor ?? null;

    try {
      return ctx.db.transaction(
        tx => {
          tx.insert(units)
            .values({
              id,
              tenantId: ctx.tenantId,
              name: input.name,
              abbreviation: input.abbreviation,
              dimension,
              standardCode,
              referenceFactor,
              isActive: input.isActive,
              createdAt: now,
              updatedAt: now,
            })
            .run();

          enqueueSyncInTransaction(
            { ...ctx, db: tx },
            {
              entityType: 'units',
              entityId: id,
              operation: 'create',
              data: { id, ...input, dimension, standardCode, referenceFactor },
            }
          );

          const created = tx.select().from(units).where(eq(units.id, id)).get()!;
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId: ctx.user!.id,
            action: 'unit.create',
            resourceType: 'unit',
            resourceId: id,
            before: null,
            after: unitAuditSnapshot(created),
          });

          return created;
        },
        { behavior: 'immediate' }
      );
    } catch (error) {
      rethrowUnitAbbreviationConflict(error, input.abbreviation);
    }
  }),

  update: adminProcedure.input(updateUnitInput).mutation(async ({ ctx, input }) => {
    const { id, ...updates } = input;

    const existing = await ctx.db
      .select()
      .from(units)
      .where(and(eq(units.id, id), eq(units.tenantId, ctx.tenantId)))
      .get();

    if (!existing) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit not found' });
    }

    const now = new Date().toISOString();
    const updateData: Record<string, unknown> = { updatedAt: now };

    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.abbreviation !== undefined) updateData.abbreviation = updates.abbreviation;
    if (updates.dimension !== undefined) updateData.dimension = updates.dimension;
    if (updates.standardCode !== undefined) updateData.standardCode = updates.standardCode;
    if (updates.referenceFactor !== undefined) updateData.referenceFactor = updates.referenceFactor;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;

    try {
      return ctx.db.transaction(
        tx => {
          const before = tx
            .select()
            .from(units)
            .where(and(eq(units.id, id), eq(units.tenantId, ctx.tenantId)))
            .get();
          const result = tx
            .update(units)
            .set(updateData)
            .where(and(eq(units.id, id), eq(units.tenantId, ctx.tenantId)))
            .run() as { changes?: number };
          // A concurrent delete since the existence check must not leave an intent.
          if (!result.changes) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit not found' });
          }

          enqueueSyncInTransaction(
            { ...ctx, db: tx },
            {
              entityType: 'units',
              entityId: id,
              operation: 'update',
              data: { id, ...updateData },
            }
          );

          const updated = tx.select().from(units).where(eq(units.id, id)).get()!;
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId: ctx.user!.id,
            action: 'unit.update',
            resourceType: 'unit',
            resourceId: id,
            before: before ? unitAuditSnapshot(before) : null,
            after: unitAuditSnapshot(updated),
          });

          return updated;
        },
        { behavior: 'immediate' }
      );
    } catch (error) {
      rethrowUnitAbbreviationConflict(error, updates.abbreviation ?? existing.abbreviation);
    }
  }),

  delete: adminProcedure.input(deleteUnitInput).mutation(async ({ ctx, input }) => {
    const existing = await ctx.db
      .select()
      .from(units)
      .where(and(eq(units.id, input.id), eq(units.tenantId, ctx.tenantId)))
      .get();

    if (!existing) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit not found' });
    }

    return ctx.db.transaction(
      tx => {
        const result = tx
          .delete(units)
          .where(and(eq(units.id, input.id), eq(units.tenantId, ctx.tenantId)))
          .run() as { changes?: number };
        if (!result.changes) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit not found' });
        }

        enqueueSyncInTransaction(
          { ...ctx, db: tx },
          {
            entityType: 'units',
            entityId: input.id,
            operation: 'delete',
            data: { id: input.id },
          }
        );
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'unit.delete',
          resourceType: 'unit',
          resourceId: input.id,
          before: unitAuditSnapshot(existing),
          after: null,
        });

        return { success: true, id: input.id };
      },
      { behavior: 'immediate' }
    );
  }),

  search: tenantProcedure.input(searchUnitsInput).query(async ({ ctx, input }) => {
    const items = await ctx.db
      .select()
      .from(units)
      .where(
        and(
          eq(units.tenantId, ctx.tenantId),
          or(like(units.name, `%${input.q}%`), like(units.abbreviation, `%${input.q}%`))
        )
      )
      .limit(input.limit)
      .all();

    return { items };
  }),

  /** List configured per-item / per-supplier package sizes and approved densities (Feature 25). */
  listPackages: tenantProcedure.input(listUnitPackagesInput).query(async ({ ctx, input }) => {
    const conditions = [eq(itemUnitPackages.tenantId, ctx.tenantId)];
    if (input.productId) conditions.push(eq(itemUnitPackages.productId, input.productId));
    if (input.supplierId) conditions.push(eq(itemUnitPackages.supplierId, input.supplierId));
    if (!input.includeInactive) conditions.push(eq(itemUnitPackages.isActive, true));

    const items = await ctx.db
      .select()
      .from(itemUnitPackages)
      .where(and(...conditions))
      .orderBy(desc(itemUnitPackages.effectiveFrom))
      .all();
    return { items };
  }),

  /**
   * Owner configures a package size (e.g. 50 kg bag) and optional approved
   * density per item and supplier. Does not alter historical snapshots.
   */
  savePackage: adminProcedure.input(saveUnitPackageInput).mutation(async ({ ctx, input }) => {
    const product = await ctx.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.tenantId, ctx.tenantId)))
      .get();
    if (!product) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
    }
    if (input.supplierId) {
      const supplier = await ctx.db
        .select({ id: providers.id })
        .from(providers)
        .where(and(eq(providers.id, input.supplierId), eq(providers.tenantId, ctx.tenantId)))
        .get();
      if (!supplier) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Supplier not found' });
      }
    }

    const packageUnit = normalizeBakeryUnit(input.packageUnit);
    if (
      !packageUnit ||
      packageUnit.dimension === 'package' ||
      packageUnit.baseUnit !== input.baseUnit
    ) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'Package unit and base unit must use the same measurement dimension',
      });
    }

    const now = new Date().toISOString();
    const densityApproved = Boolean(input.densityApproved && input.densityGramsPerMl != null);

    return ctx.db.transaction(
      tx => {
        if (input.id) {
          const existing = tx
            .select()
            .from(itemUnitPackages)
            .where(
              and(eq(itemUnitPackages.id, input.id), eq(itemUnitPackages.tenantId, ctx.tenantId))
            )
            .get();
          if (!existing) {
            throw new TRPCError({ code: 'NOT_FOUND', message: 'Unit package not found' });
          }
          const updated = { isActive: false, updatedAt: now };
          tx.update(itemUnitPackages)
            .set(updated)
            .where(
              and(eq(itemUnitPackages.id, input.id), eq(itemUnitPackages.tenantId, ctx.tenantId))
            )
            .run();
          const id = nanoid();
          const row = {
            id,
            tenantId: ctx.tenantId,
            productId: input.productId,
            supplierId: input.supplierId ?? null,
            packageName: input.packageName,
            packageSize: input.packageSize,
            packageUnit: input.packageUnit,
            baseUnit: input.baseUnit,
            densityGramsPerMl: input.densityGramsPerMl ?? null,
            densityApproved,
            densityApprovedBy: densityApproved ? ctx.user!.id : null,
            densityApprovedAt: densityApproved ? now : null,
            effectiveFrom: input.effectiveFrom ?? now,
            isActive: input.isActive,
            createdBy: ctx.user!.id,
            createdAt: now,
            updatedAt: now,
          };
          tx.insert(itemUnitPackages).values(row).run();
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId: ctx.user!.id,
            action: 'unit.update',
            resourceType: 'unit',
            resourceId: id,
            before: {
              packageSize: existing.packageSize,
              packageUnit: existing.packageUnit,
              densityGramsPerMl: existing.densityGramsPerMl,
              densityApproved: existing.densityApproved,
            },
            after: {
              packageSize: row.packageSize,
              packageUnit: row.packageUnit,
              densityGramsPerMl: row.densityGramsPerMl,
              densityApproved: row.densityApproved,
            },
          });
          return row;
        }

        const id = nanoid();
        const row = {
          id,
          tenantId: ctx.tenantId,
          productId: input.productId,
          supplierId: input.supplierId ?? null,
          packageName: input.packageName,
          packageSize: input.packageSize,
          packageUnit: input.packageUnit,
          baseUnit: input.baseUnit,
          densityGramsPerMl: input.densityGramsPerMl ?? null,
          densityApproved,
          densityApprovedBy: densityApproved ? ctx.user!.id : null,
          densityApprovedAt: densityApproved ? now : null,
          effectiveFrom: input.effectiveFrom ?? now,
          isActive: input.isActive,
          createdBy: ctx.user!.id,
          createdAt: now,
          updatedAt: now,
        };
        tx.insert(itemUnitPackages).values(row).run();
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'unit.create',
          resourceType: 'unit',
          resourceId: id,
          before: null,
          after: {
            productId: row.productId,
            supplierId: row.supplierId,
            packageSize: row.packageSize,
            packageUnit: row.packageUnit,
            baseUnit: row.baseUnit,
            densityGramsPerMl: row.densityGramsPerMl,
            densityApproved: row.densityApproved,
          },
        });
        return row;
      },
      { behavior: 'immediate' }
    );
  }),

  /** Decimal-safe unit conversion using configured package size & approved density. */
  convert: tenantProcedure.input(convertUnitInput).query(async ({ ctx, input }) => {
    let pkg: typeof itemUnitPackages.$inferSelect | undefined;
    if (input.productId) {
      if (input.supplierId) {
        pkg = await ctx.db
          .select()
          .from(itemUnitPackages)
          .where(
            and(
              eq(itemUnitPackages.tenantId, ctx.tenantId),
              eq(itemUnitPackages.productId, input.productId),
              eq(itemUnitPackages.supplierId, input.supplierId),
              eq(itemUnitPackages.isActive, true)
            )
          )
          .orderBy(desc(itemUnitPackages.effectiveFrom))
          .get();
      }
      if (!pkg) {
        pkg = await ctx.db
          .select()
          .from(itemUnitPackages)
          .where(
            and(
              eq(itemUnitPackages.tenantId, ctx.tenantId),
              eq(itemUnitPackages.productId, input.productId),
              isNull(itemUnitPackages.supplierId),
              eq(itemUnitPackages.isActive, true)
            )
          )
          .orderBy(desc(itemUnitPackages.effectiveFrom))
          .get();
      }
    }

    try {
      const snapshot = convertBakeryQuantity(input.quantity, input.fromUnit, input.toUnit, {
        packageSize: input.packageSize ?? pkg?.packageSize ?? null,
        packageUnit: input.packageUnit ?? pkg?.packageUnit ?? null,
        densityGramsPerMl: input.densityGramsPerMl ?? pkg?.densityGramsPerMl ?? null,
        densityApproved: input.densityApproved ?? pkg?.densityApproved ?? false,
        decimalPrecision: input.decimalPrecision,
      });
      return { ...snapshot, packageId: pkg?.id ?? null };
    } catch (error) {
      if (error instanceof UnitConversionError) {
        throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
      }
      throw error;
    }
  }),

  /**
   * Persist an immutable conversion snapshot tied to a business record so
   * changing a bag size later never alters historical records.
   */
  recordConversionSnapshot: operationalUnitWriteProcedure
    .input(recordConversionSnapshotInput)
    .mutation(async ({ ctx, input }) => {
      let pkg: typeof itemUnitPackages.$inferSelect | undefined;
      if (input.supplierId) {
        pkg = await ctx.db
          .select()
          .from(itemUnitPackages)
          .where(
            and(
              eq(itemUnitPackages.tenantId, ctx.tenantId),
              eq(itemUnitPackages.productId, input.productId),
              eq(itemUnitPackages.supplierId, input.supplierId),
              eq(itemUnitPackages.isActive, true)
            )
          )
          .orderBy(desc(itemUnitPackages.effectiveFrom))
          .get();
      }
      if (!pkg) {
        pkg = await ctx.db
          .select()
          .from(itemUnitPackages)
          .where(
            and(
              eq(itemUnitPackages.tenantId, ctx.tenantId),
              eq(itemUnitPackages.productId, input.productId),
              isNull(itemUnitPackages.supplierId),
              eq(itemUnitPackages.isActive, true)
            )
          )
          .orderBy(desc(itemUnitPackages.effectiveFrom))
          .get();
      }

      let snapshot;
      try {
        snapshot = convertBakeryQuantity(input.quantity, input.fromUnit, input.toUnit, {
          packageSize: input.packageSize ?? pkg?.packageSize ?? null,
          packageUnit: input.packageUnit ?? pkg?.packageUnit ?? null,
          densityGramsPerMl: input.densityGramsPerMl ?? pkg?.densityGramsPerMl ?? null,
          densityApproved: input.densityApproved ?? pkg?.densityApproved ?? false,
          decimalPrecision: input.decimalPrecision,
        });
      } catch (error) {
        if (error instanceof UnitConversionError) {
          throw new TRPCError({ code: 'BAD_REQUEST', message: error.message });
        }
        throw error;
      }

      const id = nanoid();
      const row = {
        id,
        tenantId: ctx.tenantId,
        referenceType: input.referenceType,
        referenceId: input.referenceId,
        productId: input.productId,
        supplierId: input.supplierId ?? null,
        packageId: pkg?.id ?? null,
        enteredQuantity: snapshot.enteredQuantity,
        enteredUnit: snapshot.enteredUnit,
        baseQuantity: snapshot.baseQuantity,
        baseUnit: snapshot.baseUnit,
        factorUsed: snapshot.factorUsed,
        packageSizeUsed: snapshot.packageSizeUsed,
        packageUnitUsed: snapshot.packageUnitUsed,
        densityGramsPerMlUsed: snapshot.densityGramsPerMlUsed,
        createdBy: ctx.user!.id,
        createdAt: new Date().toISOString(),
      };
      await ctx.db.insert(unitConversionSnapshots).values(row).run();
      return row;
    }),
});
