import { TRPCError } from '@trpc/server';
import { and, desc, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { z } from 'zod';
import { businessCalendarNotes } from '../../db/schema.js';
import { router } from '../init.js';
import { adminProcedure } from '../middleware/roles.js';

const noteKind = z.enum(['holiday', 'season']);
const createInput = z
  .object({
    kind: noteKind,
    title: z.string().trim().min(1).max(160),
    note: z.string().trim().max(2000).default(''),
  })
  .strict();
const updateInput = createInput.partial().extend({ id: z.string().min(1) }).strict();
const deleteInput = z.object({ id: z.string().min(1) }).strict();

export const businessCalendarNotesRouter = router({
  list: adminProcedure.query(async ({ ctx }) =>
    ctx.db
      .select()
      .from(businessCalendarNotes)
      .where(eq(businessCalendarNotes.tenantId, ctx.tenantId))
      .orderBy(desc(businessCalendarNotes.updatedAt), desc(businessCalendarNotes.id))
      .all()
  ),

  create: adminProcedure.input(createInput).mutation(async ({ ctx, input }) => {
    const now = new Date().toISOString();
    const id = nanoid();
    await ctx.db.insert(businessCalendarNotes).values({
      id,
      tenantId: ctx.tenantId,
      ...input,
      createdBy: ctx.user!.id,
      createdAt: now,
      updatedAt: now,
    });
    return ctx.db
      .select()
      .from(businessCalendarNotes)
      .where(and(eq(businessCalendarNotes.id, id), eq(businessCalendarNotes.tenantId, ctx.tenantId)))
      .get()!;
  }),

  update: adminProcedure.input(updateInput).mutation(async ({ ctx, input }) => {
    const { id, ...updates } = input;
    const existing = await ctx.db
      .select({ id: businessCalendarNotes.id })
      .from(businessCalendarNotes)
      .where(and(eq(businessCalendarNotes.id, id), eq(businessCalendarNotes.tenantId, ctx.tenantId)))
      .get();
    if (!existing) throw new TRPCError({ code: 'NOT_FOUND', message: 'Calendar note not found' });
    await ctx.db
      .update(businessCalendarNotes)
      .set({ ...updates, updatedAt: new Date().toISOString() })
      .where(and(eq(businessCalendarNotes.id, id), eq(businessCalendarNotes.tenantId, ctx.tenantId)));
    return ctx.db
      .select()
      .from(businessCalendarNotes)
      .where(and(eq(businessCalendarNotes.id, id), eq(businessCalendarNotes.tenantId, ctx.tenantId)))
      .get()!;
  }),

  delete: adminProcedure.input(deleteInput).mutation(async ({ ctx, input }) => {
    const deleted = await ctx.db
      .delete(businessCalendarNotes)
      .where(
        and(
          eq(businessCalendarNotes.id, input.id),
          eq(businessCalendarNotes.tenantId, ctx.tenantId)
        )
      )
      .run();
    if (deleted.changes !== 1) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'Calendar note not found' });
    }
    return { success: true };
  }),
});
