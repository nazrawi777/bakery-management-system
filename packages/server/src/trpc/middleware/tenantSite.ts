import { TRPCError } from '@trpc/server';
import { and, asc, eq, gt, isNull, or } from 'drizzle-orm';
import type { UserRole } from '@puntovivo/shared/roles';
import type { DatabaseInstance } from '../../db/index.js';
import { sites, userSiteAssignments } from '../../db/schema.js';
import { ServerErrorWithCode } from '../../lib/errorCodes.js';

function activeAssignmentFilter(nowIso: string) {
  return and(
    eq(userSiteAssignments.isActive, true),
    or(isNull(userSiteAssignments.expiresAt), gt(userSiteAssignments.expiresAt, nowIso))
  );
}

/**
 * Multi-tenant site-scope guard.
 *
 * Assert that `siteId` belongs to `tenantId` before any procedure operates on
 * it, so a user can never reach a site from another tenant. Shared by every
 * router that accepts a `siteId` (inventory, sites, sequentials, peripherals)
 * instead of copy-pasting the same check per router. Throws `NOT_FOUND` when
 * the site does not exist for the tenant; returns the row for callers that
 * want it.
 */
export async function ensureTenantSite(db: DatabaseInstance, tenantId: string, siteId: string) {
  const site = await db
    .select()
    .from(sites)
    .where(and(eq(sites.id, siteId), eq(sites.tenantId, tenantId)))
    .get();

  if (!site) {
    throw new TRPCError({ code: 'NOT_FOUND', message: 'Site not found' });
  }

  return site;
}

/**
 * Enforce both tenant ownership and per-user shop assignment for `siteId`.
 * Admins have access to every site of their tenant; all other roles require
 * an active, non-expired `user_site_assignments` row using server time.
 */
export async function ensureUserSiteAccess(
  db: DatabaseInstance,
  params: {
    tenantId: string;
    userId: string;
    role: UserRole;
    siteId: string;
    nowIso?: string;
  }
) {
  const site = await ensureTenantSite(db, params.tenantId, params.siteId);
  if (params.role === 'admin') {
    return site;
  }

  const nowIso = params.nowIso ?? new Date().toISOString();
  const assignment = await db
    .select({ id: userSiteAssignments.id })
    .from(userSiteAssignments)
    .where(
      and(
        eq(userSiteAssignments.tenantId, params.tenantId),
        eq(userSiteAssignments.userId, params.userId),
        eq(userSiteAssignments.siteId, params.siteId),
        activeAssignmentFilter(nowIso)
      )
    )
    .get();

  if (!assignment) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'You are not assigned to this shop',
      cause: new ServerErrorWithCode('SITE_ACCESS_DENIED', 'You are not assigned to this shop', {
        siteId: params.siteId,
      }),
    });
  }

  return site;
}

/**
 * Resolve the active site ID for a non-admin user in `createContext`.
 * - If `requestedSiteId` is provided, requires an active site in the tenant AND
 *   an active, non-expired assignment for that user, else throws 403.
 * - If `requestedSiteId` is omitted, returns the first active assigned site
 *   ordered by site name, or throws 403 `NO_ASSIGNED_SITE` if none exist.
 */
export async function resolveAssignedSiteForUser(
  db: DatabaseInstance,
  params: {
    tenantId: string;
    userId: string;
    requestedSiteId: string | null;
    nowIso?: string;
  }
): Promise<string> {
  const nowIso = params.nowIso ?? new Date().toISOString();

  if (params.requestedSiteId) {
    const assigned = await db
      .select({ id: sites.id })
      .from(sites)
      .innerJoin(
        userSiteAssignments,
        and(
          eq(userSiteAssignments.siteId, sites.id),
          eq(userSiteAssignments.tenantId, params.tenantId),
          eq(userSiteAssignments.userId, params.userId)
        )
      )
      .where(
        and(
          eq(sites.id, params.requestedSiteId),
          eq(sites.tenantId, params.tenantId),
          eq(sites.isActive, true),
          activeAssignmentFilter(nowIso)
        )
      )
      .get();

    if (!assigned) {
      throw new TRPCError({
        code: 'FORBIDDEN',
        message: 'You are not assigned to this shop',
        cause: new ServerErrorWithCode('SITE_ACCESS_DENIED', 'You are not assigned to this shop', {
          siteId: params.requestedSiteId,
        }),
      });
    }

    return assigned.id;
  }

  const fallback = await db
    .select({ id: sites.id })
    .from(sites)
    .innerJoin(
      userSiteAssignments,
      and(
        eq(userSiteAssignments.siteId, sites.id),
        eq(userSiteAssignments.tenantId, params.tenantId),
        eq(userSiteAssignments.userId, params.userId)
      )
    )
    .where(
      and(
        eq(sites.tenantId, params.tenantId),
        eq(sites.isActive, true),
        activeAssignmentFilter(nowIso)
      )
    )
    .orderBy(asc(sites.name))
    .get();

  if (!fallback) {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'No shop assigned, ask the owner',
      cause: new ServerErrorWithCode('NO_ASSIGNED_SITE', 'No shop assigned, ask the owner'),
    });
  }

  return fallback.id;
}

export async function listAssignedSiteIdsForUser(
  db: DatabaseInstance,
  params: { tenantId: string; userId: string; nowIso?: string }
): Promise<string[]> {
  const nowIso = params.nowIso ?? new Date().toISOString();
  const rows = await db
    .select({ siteId: userSiteAssignments.siteId })
    .from(userSiteAssignments)
    .where(
      and(
        eq(userSiteAssignments.tenantId, params.tenantId),
        eq(userSiteAssignments.userId, params.userId),
        activeAssignmentFilter(nowIso)
      )
    )
    .all();
  return rows.map(row => row.siteId);
}
