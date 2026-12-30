import { eq } from 'drizzle-orm';

import type { DatabaseInstance } from '../db/index.js';
import { tenants } from '../db/schema.js';
import { readTenantSettingsRow } from './tenant-settings-read.js';

export interface TimeClockSettings {
  requireTimeClock: boolean;
}

export const DEFAULT_TIME_CLOCK_SETTINGS: TimeClockSettings = {
  requireTimeClock: false,
};

export function resolveTimeClockSettingsSync(
  db: DatabaseInstance,
  tenantId: string
): TimeClockSettings {
  const tenant = readTenantSettingsRow(db, tenantId);
  const blob = (tenant?.settings ?? {}) as Record<string, unknown>;
  const timeClock = (blob.timeClock ?? {}) as Record<string, unknown>;
  return {
    requireTimeClock:
      typeof timeClock.requireTimeClock === 'boolean'
        ? timeClock.requireTimeClock
        : DEFAULT_TIME_CLOCK_SETTINGS.requireTimeClock,
  };
}

export function writeTimeClockSettingsSync(
  db: DatabaseInstance,
  tenantId: string,
  patch: Partial<TimeClockSettings>
): { before: TimeClockSettings; after: TimeClockSettings; changed: boolean } {
  const tenant = db
    .select({ settings: tenants.settings })
    .from(tenants)
    .where(eq(tenants.id, tenantId))
    .get();
  const settings = (tenant?.settings ?? {}) as Record<string, unknown>;
  const stored = (settings.timeClock ?? {}) as Record<string, unknown>;
  const before = resolveTimeClockSettingsSync(db, tenantId);
  if (patch.requireTimeClock === undefined) return { before, after: before, changed: false };
  const after = { requireTimeClock: patch.requireTimeClock };
  if (before.requireTimeClock === after.requireTimeClock) return { before, after: before, changed: false };
  settings.timeClock = { ...stored, ...after };
  db.update(tenants)
    .set({ settings, updatedAt: new Date().toISOString() })
    .where(eq(tenants.id, tenantId))
    .run();
  return { before, after, changed: true };
}

export async function resolveTimeClockSettings(
  db: DatabaseInstance,
  tenantId: string
): Promise<TimeClockSettings> {
  return resolveTimeClockSettingsSync(db, tenantId);
}
