/**
 * Authenticated desktop sync summaries and trigger.
 * Domain mutations and outbox payloads are not renderer IPC capabilities.
 * @module main/server-host/desktop-sync
 */
import {
  and,
  eq,
  sql,
  syncConflicts,
  syncOutbox,
  ensureSyncConflict,
  findEntity,
  getSyncEntityConfiguration,
  hasPendingConflict,
  markEntityAsSynced,
  markOutboxFailure,
  saveLastSyncAt,
} from '@puntovivo/server';
import type { DesktopSyncStatusResult, DesktopSyncTriggerResult } from './contract.ts';
import {
  type SyncDatabase,
  desktopPendingSyncWhere,
  desktopProcessableSyncWhere,
  getLastSyncAt,
} from './desktop-sync-helpers.ts';

export async function getDesktopSyncStatus(
  database: SyncDatabase,
  tenantId?: string
): Promise<DesktopSyncStatusResult> {
  const [queueRow, conflictRow, lastSync] = await Promise.all([
    tenantId
      ? database
          .select({ count: sql<number>`count(*)` })
          .from(syncOutbox)
          .where(desktopPendingSyncWhere(tenantId))
          .get()
      : database
          .select({ count: sql<number>`count(*)` })
          .from(syncOutbox)
          .where(desktopPendingSyncWhere())
          .get(),
    tenantId
      ? database
          .select({ count: sql<number>`count(*)` })
          .from(syncConflicts)
          .where(and(eq(syncConflicts.tenantId, tenantId), eq(syncConflicts.status, 'pending')))
          .get()
      : database
          .select({ count: sql<number>`count(*)` })
          .from(syncConflicts)
          .where(eq(syncConflicts.status, 'pending'))
          .get(),
    getLastSyncAt(database, tenantId),
  ]);

  return {
    isOnline: true,
    lastSync,
    pendingItems: queueRow?.count ?? 0,
    conflicts: conflictRow?.count ?? 0,
  };
}

export async function handleDesktopTriggerSync(
  database: SyncDatabase,
  tenantId: string
): Promise<DesktopSyncTriggerResult> {
  const items = await database
    .select({ id: syncOutbox.id })
    .from(syncOutbox)
    .where(desktopProcessableSyncWhere(tenantId))
    .orderBy(syncOutbox.createdAt)
    .all();
  const processedIds: string[] = [];
  const errors: string[] = [];

  for (const item of items) {
    const outcome = database.transaction(
      () => {
        const current = database
          .select({
            status: syncOutbox.status,
            entityType: syncOutbox.entityType,
            entityId: syncOutbox.entityId,
            operation: syncOutbox.operation,
            payload: syncOutbox.payload,
          })
          .from(syncOutbox)
          .where(and(eq(syncOutbox.id, item.id), eq(syncOutbox.tenantId, tenantId)))
          .get();
        if (!current || (current.status !== 'queued' && current.status !== 'retrying')) {
          return { kind: 'skipped' } as const;
        }
        const now = new Date().toISOString();

        const existingConflictId = hasPendingConflict(
          database,
          tenantId,
          current.entityType,
          current.entityId
        );
        if (existingConflictId) {
          const message = `Pending conflict blocks ${current.entityType}:${current.entityId}`;
          markOutboxFailure(database, tenantId, item.id, message, now);
          return { kind: 'failure', message } as const;
        }

        const config = getSyncEntityConfiguration(current.entityType);
        if (!config) {
          const message = `Unsupported sync entity type: ${current.entityType}`;
          markOutboxFailure(database, tenantId, item.id, message, now);
          return { kind: 'failure', message } as const;
        }

        if (current.operation !== 'delete') {
          const exists = findEntity(database, config, tenantId, current.entityId);
          if (!exists) {
            const message = `Unable to sync ${current.entityType}:${current.entityId} because the local record is missing`;
            ensureSyncConflict(database, {
              tenantId,
              entityType: current.entityType,
              entityId: current.entityId,
              localData: (current.payload ?? {}) as Record<string, unknown>,
              remoteData: {},
            });
            markOutboxFailure(database, tenantId, item.id, message, now);
            return { kind: 'failure', message } as const;
          }

          markEntityAsSynced(database, config, tenantId, current.entityId, now);
        }

        database
          .update(syncOutbox)
          .set({ status: 'synced', lastError: null, updatedAt: now })
          .where(and(eq(syncOutbox.id, item.id), eq(syncOutbox.tenantId, tenantId)))
          .run();
        saveLastSyncAt(database, tenantId, now);
        return { kind: 'processed' } as const;
      },
      { behavior: 'immediate' }
    );

    if (outcome.kind === 'processed') {
      processedIds.push(item.id);
    } else if (outcome.kind === 'failure') {
      errors.push(outcome.message);
    }
  }

  const status = await getDesktopSyncStatus(database, tenantId);
  return {
    success: errors.length === 0,
    synced: processedIds.length,
    errors,
    ...status,
  };
}
