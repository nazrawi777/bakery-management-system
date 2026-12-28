import { z } from 'zod';

const baseLineInput = z.object({
  productId: z.string().min(1),
  supplierId: z.string().min(1).nullable().optional(),
  quantity: z.number().min(0).finite(),
  unit: z.enum(['bag', 'kg', 'g', 'litre', 'ml', 'piece']),
});

export const createOpeningPlanInput = z.object({
  businessDate: z.iso.date(),
});

export const listOpeningBalancesInput = z.object({
  businessDate: z.iso.date().optional(),
});

export const saveOpeningDraftInput = z.object({
  sessionId: z.string().min(1),
  openingCashAmount: z.number().min(0).finite(),
  lines: z.array(baseLineInput).max(2000),
});

export const approveOpeningInput = z.object({ sessionId: z.string().min(1) });

export const correctOpeningInput = z.discriminatedUnion('correctionType', [
  z.object({
    sessionId: z.string().min(1),
    correctionType: z.literal('stock'),
    productId: z.string().min(1),
    correctedAmount: z.number().min(0).finite(),
    reason: z.string().trim().min(1).max(500),
  }),
  z.object({
    sessionId: z.string().min(1),
    correctionType: z.literal('cash'),
    correctedAmount: z.number().min(0).finite(),
    reason: z.string().trim().min(1).max(500),
  }),
]);
