/** Manager-facing recipes and immutable inventory transformation executions. */

import { TRPCError } from '@trpc/server';
import {
  createTransformationRecipe,
  executeInventoryTransformation,
  updateTransformationRecipe,
  voidInventoryTransformation,
} from '../../application/inventory/index.js';
import { ServerErrorWithCode } from '../../lib/errorCodes.js';
import {
  getInventoryTransformationRecord,
  getTransformationRecipeRecord,
  listInventoryTransformationRecords,
  listTransformationRecipeRecords,
} from '../../services/inventory-transformations/index.js';
import { router } from '../init.js';
import { asCriticalCommandContext } from '../middleware/commandEnvelope.js';
import {
  criticalCommandManagerOrAdminProcedure,
  criticalCommandProductionProcedure,
} from '../middleware/criticalCommand.js';
import { managerOrAdminProcedure, productionProcedure } from '../middleware/roles.js';
import { ensureUserSiteAccess } from '../middleware/tenantSite.js';
import {
  createTransformationRecipeInput,
  executeInventoryTransformationInput,
  getInventoryTransformationInput,
  getTransformationRecipeInput,
  listInventoryTransformationsInput,
  listTransformationRecipesInput,
  updateTransformationRecipeInput,
  voidInventoryTransformationInput,
} from '../schemas/inventoryTransformations.js';
import { resolveTenantBusinessClock } from '../../services/pharmacy/business-clock.js';

function notFound(code: 'TRANSFORMATION_RECIPE_NOT_FOUND' | 'TRANSFORMATION_NOT_FOUND') {
  return new TRPCError({
    code: 'NOT_FOUND',
    message:
      code === 'TRANSFORMATION_RECIPE_NOT_FOUND' ? 'Recipe not found' : 'Transformation not found',
    cause: new ServerErrorWithCode(code, 'Tenant-scoped transformation record not found'),
  });
}

export const inventoryTransformationsRouter = router({
  listRecipes: managerOrAdminProcedure
    .input(listTransformationRecipesInput)
    .query(async ({ ctx, input }) => {
      if (input?.siteId) {
        await ensureUserSiteAccess(ctx.db, {
          tenantId: ctx.tenantId,
          userId: ctx.user!.id,
          role: ctx.user!.role,
          siteId: input.siteId,
        });
      }
      return listTransformationRecipeRecords(ctx.db, ctx.tenantId, {
        ...(input?.siteId ? { siteId: input.siteId } : {}),
        ...(input?.q ? { q: input.q } : {}),
        activeOnly: input?.activeOnly ?? true,
        limit: input?.limit ?? 200,
      });
    }),

  getRecipe: managerOrAdminProcedure.input(getTransformationRecipeInput).query(({ ctx, input }) => {
    const recipe = getTransformationRecipeRecord(ctx.db, ctx.tenantId, input.id);
    if (!recipe) throw notFound('TRANSFORMATION_RECIPE_NOT_FOUND');
    return recipe;
  }),

  createRecipe: criticalCommandManagerOrAdminProcedure
    .input(createTransformationRecipeInput)
    .mutation(({ ctx, input }) => createTransformationRecipe(asCriticalCommandContext(ctx), input)),

  updateRecipe: criticalCommandManagerOrAdminProcedure
    .input(updateTransformationRecipeInput)
    .mutation(({ ctx, input }) => updateTransformationRecipe(asCriticalCommandContext(ctx), input)),

  list: productionProcedure
    .input(listInventoryTransformationsInput)
    .query(async ({ ctx, input }) => {
      if (input.siteId) {
        await ensureUserSiteAccess(ctx.db, {
          tenantId: ctx.tenantId,
          userId: ctx.user!.id,
          role: ctx.user!.role,
          siteId: input.siteId,
        });
      }
      const result = listInventoryTransformationRecords(ctx.db, ctx.tenantId, input);
      if (ctx.user?.role !== 'factory_staff') {
        return result;
      }
      return {
        items: result.items.map(item => ({
          id: item.id,
          siteId: item.siteId,
          siteName: item.siteName,
          recipeId: item.recipeId,
          name: item.recipeNameSnapshot,
          kind: item.kindSnapshot,
          status: item.status,
          executedBy: item.executedBy,
          executedByName: item.executedByName,
          voidedAt: item.voidedAt,
          createdAt: item.createdAt,
          inputCount: item.inputCount,
          outputCount: item.outputCount,
        })),
        page: result.page,
        perPage: result.perPage,
        pages: result.totalPages,
      } as unknown as typeof result;
    }),

  getById: managerOrAdminProcedure
    .input(getInventoryTransformationInput)
    .query(({ ctx, input }) => {
      const transformation = getInventoryTransformationRecord(ctx.db, ctx.tenantId, input.id);
      if (!transformation) throw notFound('TRANSFORMATION_NOT_FOUND');
      return transformation;
    }),

  execute: criticalCommandProductionProcedure
    .input(executeInventoryTransformationInput)
    .mutation(async ({ ctx, input }) => {
      const clock = await resolveTenantBusinessClock(ctx.db, ctx.tenantId);
      const result = await executeInventoryTransformation(
        {
          ...asCriticalCommandContext(ctx),
          nowIso: clock.nowIso,
          businessDate: clock.businessDate,
          businessTimezone: clock.timezone,
          countryCode: clock.countryCode,
          localeVersion: clock.localeVersion,
        },
        input
      );
      if (ctx.user?.role !== 'factory_staff') {
        return result;
      }
      return {
        id: result.id,
        siteId: result.siteId,
        recipeId: result.recipeId,
        name: result.recipeNameSnapshot,
        status: result.status,
        createdAt: result.createdAt,
        inputs: result.inputs.map(line => ({
          id: line.id,
          productId: line.productId,
          name: line.productName,
          sku: line.productSku,
          quantity: line.baseQuantity,
          lot: line.lotNumber ?? line.lotId,
          expiry: line.expiresAt,
          status: line.sourceStatus,
        })),
        outputs: result.outputs.map(line => ({
          id: line.id,
          productId: line.productId,
          name: line.productName,
          sku: line.productSku,
          quantity: line.baseQuantity,
          lot: line.lotNumber ?? line.lotId,
          expiry: line.expiresAt,
          role: line.role,
        })),
        waste: result.waste.map(line => ({
          id: line.id,
          transformationInputId: line.transformationInputId,
          quantity: line.baseQuantity,
          reason: line.reason,
        })),
      } as unknown as typeof result;
    }),

  void: criticalCommandManagerOrAdminProcedure
    .input(voidInventoryTransformationInput)
    .mutation(async ({ ctx, input }) => {
      const clock = await resolveTenantBusinessClock(ctx.db, ctx.tenantId);
      return voidInventoryTransformation(
        {
          ...asCriticalCommandContext(ctx),
          nowIso: clock.nowIso,
          businessDate: clock.businessDate,
          businessTimezone: clock.timezone,
          countryCode: clock.countryCode,
          localeVersion: clock.localeVersion,
        },
        input
      );
    }),
});
