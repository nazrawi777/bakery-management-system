/** manager/admin comprehensive day-close report namespace. */

import { tryBroadcastCompanionInvalidation } from '../../../services/companion/invalidation.js';
import { dispatchOwnerPush } from '../../../services/push/notify.js';
import { computeComprehensiveDayCloseReport } from '../../../services/reports/comprehensive-day-close.js';
import { computeDayCloseChecklist } from '../../../services/reports/day-close-checklist.js';
import { recordDayCloseSessionReview } from '../../../services/reports/day-close-session-review.js';
import { TRPCError } from '@trpc/server';
import {
  getDayCloseSignoff,
  getDayCloseSignoffMetadata,
  signDayClose,
} from '../../../services/reports/day-close-signoff.js';
import { router } from '../../init.js';
import { asCriticalCommandContext } from '../../middleware/commandEnvelope.js';
import {
  criticalCommandAdminProcedure,
  criticalCommandManagerOrAdminProcedure,
} from '../../middleware/criticalCommand.js';
import { accountingReadProcedure } from '../../middleware/roles.js';
import {
  comprehensiveDayCloseReportOutput,
  dayCloseChecklistOutput,
  dayClosePreviewInput,
  dayCloseSignOffInput,
  dayCloseSessionReviewInput,
  dayCloseSessionReviewOutput,
  dayCloseSignoffMetadataOutput,
  dayCloseSignoffOutput,
} from '../../schemas/reports.js';

export const dayCloseReportsRouter = router({
  preview: accountingReadProcedure
    .input(dayClosePreviewInput)
    .output(comprehensiveDayCloseReportOutput)
    .query(({ ctx, input }) =>
      computeComprehensiveDayCloseReport(ctx.db, {
        tenantId: ctx.tenantId,
        date: input.date,
      })
    ),
  /** Registers and parked sales behind the guided close, row by row. */
  checklist: accountingReadProcedure
    .input(dayClosePreviewInput)
    .output(dayCloseChecklistOutput)
    .query(({ ctx, input }) =>
      computeDayCloseChecklist(ctx.db, { tenantId: ctx.tenantId, date: input.date })
    ),
  recordSessionReview: criticalCommandAdminProcedure
    .input(dayCloseSessionReviewInput)
    .output(dayCloseSessionReviewOutput)
    .mutation(({ ctx, input }) => {
      if (!ctx.user) {
        throw new TRPCError({ code: 'UNAUTHORIZED' });
      }
      return recordDayCloseSessionReview(ctx.db, {
        tenantId: ctx.tenantId,
        actorId: ctx.user.id,
        ...input,
      });
    }),
  signoff: accountingReadProcedure
    .input(dayClosePreviewInput)
    .output(dayCloseSignoffOutput.nullable())
    .query(({ ctx, input }) => getDayCloseSignoff(ctx.db, ctx.tenantId, input.date)),
  /**
   * Same evidence, same hash verification, without the report snapshot.
   * The companion asks only whether the day is signed and by whom, and a
   * phone on a weak connection should not pull the payments, cash and
   * fiscal blocks to render one line.
   */
  signoffMetadata: accountingReadProcedure
    .input(dayClosePreviewInput)
    .output(dayCloseSignoffMetadataOutput.nullable())
    .query(({ ctx, input }) => getDayCloseSignoffMetadata(ctx.db, ctx.tenantId, input.date)),
  signOff: criticalCommandManagerOrAdminProcedure
    .input(dayCloseSignOffInput)
    .output(dayCloseSignoffMetadataOutput)
    .mutation(async ({ ctx, input }) => {
      const criticalCtx = asCriticalCommandContext(ctx);
      const signed = await signDayClose(criticalCtx.db, {
        tenantId: criticalCtx.tenantId,
        actorId: criticalCtx.user.id,
        date: input.date,
        operationId: criticalCtx.envelope.operationId,
        signature: input.signature,
      });
      tryBroadcastCompanionInvalidation({
        sse: criticalCtx.req?.server?.sse,
        tenantId: criticalCtx.tenantId,
        scope: 'day_close',
        log: criticalCtx.req?.server?.log,
      });
      dispatchOwnerPush(criticalCtx.db, {
        kind: 'day_sealed',
        tenantId: criticalCtx.tenantId,
        actorId: criticalCtx.user.id,
        date: input.date,
      });
      return signed;
    }),
});

export type DayCloseReportsRouter = typeof dayCloseReportsRouter;
