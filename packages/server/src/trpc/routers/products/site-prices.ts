import { TRPCError } from '@trpc/server';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { productSitePrices, products } from '../../../db/schema.js';
import { writeAuditLog } from '../../../services/audit-logs.js';
import { adminProcedure, nonFactoryStaffProcedure } from '../../middleware/roles.js';
import { ensureUserSiteAccess, ensureTenantSite } from '../../middleware/tenantSite.js';
import {
  getProductSitePricesInput,
  setProductSitePriceInput,
} from '../../schemas/products.js';

export const productSitePriceProcedures = {
  sitePrices: nonFactoryStaffProcedure
    .input(getProductSitePricesInput)
    .query(async ({ ctx, input }) => {
      await ensureUserSiteAccess(ctx.db, {
        tenantId: ctx.tenantId,
        userId: ctx.user!.id,
        role: ctx.user!.role,
        siteId: input.siteId,
      });
      const product = await ctx.db
        .select({ id: products.id })
        .from(products)
        .where(and(eq(products.id, input.productId), eq(products.tenantId, ctx.tenantId)))
        .get();
      if (!product) throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });
      return {
        items: await ctx.db
          .select()
          .from(productSitePrices)
          .where(
            and(
              eq(productSitePrices.tenantId, ctx.tenantId),
              eq(productSitePrices.productId, input.productId),
              eq(productSitePrices.siteId, input.siteId)
            )
          )
          .all(),
      };
    }),

  setSitePrice: adminProcedure.input(setProductSitePriceInput).mutation(async ({ ctx, input }) => {
    await ensureTenantSite(ctx.db, ctx.tenantId, input.siteId);
    const product = await ctx.db
      .select({ id: products.id })
      .from(products)
      .where(and(eq(products.id, input.productId), eq(products.tenantId, ctx.tenantId)))
      .get();
    if (!product) throw new TRPCError({ code: 'NOT_FOUND', message: 'Product not found' });

    const now = new Date().toISOString();
    return ctx.db.transaction(
      tx => {
        const existing = tx
          .select()
          .from(productSitePrices)
          .where(
            and(
              eq(productSitePrices.tenantId, ctx.tenantId),
              eq(productSitePrices.siteId, input.siteId),
              eq(productSitePrices.productId, input.productId)
            )
          )
          .get();
        const row = {
          id: existing?.id ?? nanoid(),
          tenantId: ctx.tenantId,
          siteId: input.siteId,
          productId: input.productId,
          price: input.price,
          effectiveFrom: input.effectiveFrom ?? now,
          createdBy: existing?.createdBy ?? ctx.user!.id,
          createdAt: existing?.createdAt ?? now,
          updatedAt: now,
        };
        if (existing) {
          tx.update(productSitePrices)
            .set(row)
            .where(eq(productSitePrices.id, existing.id))
            .run();
        } else {
          tx.insert(productSitePrices).values(row).run();
        }
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'product.update',
          resourceType: 'product',
          resourceId: input.productId,
          before: existing ? { siteId: existing.siteId, price: existing.price } : null,
          after: { siteId: input.siteId, price: input.price, effectiveFrom: row.effectiveFrom },
        });
        return row;
      },
      { behavior: 'immediate' }
    );
  }),
};
