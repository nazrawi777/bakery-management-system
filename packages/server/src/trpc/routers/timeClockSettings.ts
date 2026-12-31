import { z } from 'zod';

import { writeAuditLog } from '../../services/audit-logs.js';
import {
  DEFAULT_TIME_CLOCK_SETTINGS,
  resolveTimeClockSettings,
  writeTimeClockSettingsSync,
} from '../../services/time-clock-settings.js';
import { router } from '../init.js';
import { adminProcedure, managerOrAdminProcedure } from '../middleware/roles.js';

export const timeClockSettingsRouter = router({
  get: managerOrAdminProcedure.query(async ({ ctx }) => ({
    ...(await resolveTimeClockSettings(ctx.db, ctx.tenantId)),
    defaults: DEFAULT_TIME_CLOCK_SETTINGS,
  })),

  update: adminProcedure
    .input(z.object({ requireTimeClock: z.boolean() }).strict())
    .mutation(async ({ ctx, input }) => {
      return ctx.db.transaction(tx => {
        const { before, after, changed } = writeTimeClockSettingsSync(tx, ctx.tenantId, input);
        if (changed) {
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId: ctx.user!.id,
            action: 'time_clock.settings.update',
            resourceType: 'tenant',
            resourceId: ctx.tenantId,
            before: { ...before },
            after: { ...after },
          });
        }
        return after;
      });
    }),
});

export type TimeClockSettingsRouter = typeof timeClockSettingsRouter;
