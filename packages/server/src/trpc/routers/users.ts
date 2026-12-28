import { TRPCError } from '@trpc/server';
import { and, asc, eq, inArray, like, or, sql } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { router } from '../init.js';
import { adminProcedure } from '../middleware/roles.js';
import { tenantProcedure } from '../middleware/tenant.js';
import { criticalCommandAdminProcedure } from '../middleware/criticalCommand.js';
import { sites, userSiteAssignments, users } from '../../db/schema.js';
import { enqueueSync } from '../../services/sync/enqueue.js';
import { clearRefreshCookie } from '../../security/authTokens.js';
import {
  assignShopInput,
  createUserInput,
  listUsersInput,
  resetUserPasswordInput,
  revokeShopInput,
  setUserStaffPinInput,
  setMyLanguagePreferenceInput,
  shopAssignmentsInput,
  updateUserInput,
} from '../schemas/users.js';
import { writeAuditLog } from '../../services/audit-logs.js';
import { hashPasswordSecurely } from '../../security/passwords.js';
import { rateLimitFor } from '../middleware/procedureRateLimit.js';
import { hashStaffPin } from '../../security/staffPins.js';
import {
  assertPasswordMeetsPolicy,
  recordPasswordChangedAt,
  resolvePasswordPolicySync,
} from '../../services/password-policy.js';

export const usersRouter = router({
  getMyLanguagePreference: tenantProcedure.query(async ({ ctx }) => {
    const row = await ctx.db
      .select({ language: users.preferredLanguage })
      .from(users)
      .where(and(eq(users.id, ctx.user!.id), eq(users.tenantId, ctx.tenantId)))
      .get();
    if (!row) throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
    return { language: row.language === 'es' ? 'am' : row.language };
  }),

  setMyLanguagePreference: tenantProcedure
    .input(setMyLanguagePreferenceInput)
    .mutation(async ({ ctx, input }) => {
      const result = await ctx.db
        .update(users)
        .set({ preferredLanguage: input.language, updatedAt: new Date().toISOString() })
        .where(and(eq(users.id, ctx.user!.id), eq(users.tenantId, ctx.tenantId)))
        .run();
      if (result.changes !== 1) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }
      return { language: input.language };
    }),

  list: adminProcedure.input(listUsersInput).query(async ({ ctx, input }) => {
    const { page, perPage, search, isActive } = input;
    const offset = (page - 1) * perPage;

    const conditions = [eq(users.tenantId, ctx.tenantId)];
    if (search) {
      conditions.push(or(like(users.name, `%${search}%`), like(users.email, `%${search}%`))!);
    }
    if (isActive !== undefined) {
      conditions.push(eq(users.isActive, isActive));
    }

    const where = and(...conditions);
    const [items, countResult] = await Promise.all([
      ctx.db
        .select({
          id: users.id,
          tenantId: users.tenantId,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
          hasPin: sql<boolean>`${users.staffPinHash} is not null`.mapWith(Boolean),
        })
        .from(users)
        .where(where)
        .limit(perPage)
        .offset(offset)
        .all(),
      ctx.db
        .select({ count: sql<number>`count(*)` })
        .from(users)
        .where(where)
        .get(),
    ]);

    const totalItems = countResult?.count ?? 0;

    return {
      items,
      page,
      perPage,
      totalItems,
      totalPages: Math.ceil(totalItems / perPage),
    };
  }),

  create: criticalCommandAdminProcedure
    .use(
      // cap admin user creation at 20/hour per actor so a
      // stolen admin token cannot enumerate or seed accounts quickly.
      rateLimitFor({
        name: 'users.create',
        max: 20,
        windowMs: 60 * 60_000,
        keyBy: ['userId'],
      })
    )
    .input(createUserInput)
    .mutation(async ({ ctx, input }) => {
      const policy = resolvePasswordPolicySync(ctx.db, ctx.tenantId);
      assertPasswordMeetsPolicy(input.password, policy);

      const existing = await ctx.db.select().from(users).where(eq(users.email, input.email)).get();
      if (existing) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'A user with this email already exists',
        });
      }

      const requestedSiteIds = Array.from(new Set(input.siteIds ?? []));
      if (requestedSiteIds.length > 0) {
        const tenantSites = await ctx.db
          .select({ id: sites.id })
          .from(sites)
          .where(and(eq(sites.tenantId, ctx.tenantId), inArray(sites.id, requestedSiteIds)))
          .all();
        if (tenantSites.length !== requestedSiteIds.length) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Site not found' });
        }
      }

      const now = new Date().toISOString();
      const id = nanoid();
      // Must hash BEFORE the sync transaction — better-sqlite3 transactions
      // are synchronous and cannot await argon2.
      const passwordHash = await hashPasswordSecurely(input.password);
      const actorId = ctx.user!.id;

      // user lifecycle writes plus their audit row share a single
      // atomic boundary, same pattern as cashSessions.close.
      ctx.db.transaction(tx => {
        tx.insert(users)
          .values({
            id,
            tenantId: ctx.tenantId,
            email: input.email,
            name: input.name,
            passwordHash,
            role: input.role,
            isActive: input.isActive,
            createdAt: now,
            updatedAt: now,
          })
          .run();
        recordPasswordChangedAt(tx, {
          userId: id,
          tenantId: ctx.tenantId,
          changedAt: now,
          mustChange: policy.requireChangeAfterAdminSet,
        });

        for (const siteId of requestedSiteIds) {
          const assignmentId = nanoid();
          tx.insert(userSiteAssignments)
            .values({
              id: assignmentId,
              tenantId: ctx.tenantId,
              userId: id,
              siteId,
              isActive: true,
              grantedBy: actorId,
              grantedAt: now,
              expiresAt: null,
            })
            .run();
          writeAuditLog({
            tx,
            tenantId: ctx.tenantId,
            actorId,
            action: 'user.site.assign',
            resourceType: 'user_site_assignment',
            resourceId: assignmentId,
            before: null,
            after: { userId: id, siteId, isActive: true, expiresAt: null },
            metadata: { targetRole: input.role },
          });
        }

        // New-account snapshot — PII stays in `after` only because `before`
        // is null for a create. Password hash is intentionally never recorded.
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId,
          action: 'user.create',
          resourceType: 'user',
          resourceId: id,
          before: null,
          after: {
            email: input.email,
            name: input.name,
            role: input.role,
            isActive: input.isActive,
            ...(requestedSiteIds.length > 0 ? { siteIds: requestedSiteIds } : {}),
          },
          metadata: null,
        });
      });

      await enqueueSync(ctx, {
        entityType: 'users',
        entityId: id,
        operation: 'create',
        data: {
          id,
          email: input.email,
          name: input.name,
          role: input.role,
          isActive: input.isActive,
        },
      });

      return (await ctx.db
        .select({
          id: users.id,
          tenantId: users.tenantId,
          email: users.email,
          name: users.name,
          role: users.role,
          isActive: users.isActive,
          createdAt: users.createdAt,
          updatedAt: users.updatedAt,
          hasPin: sql<boolean>`${users.staffPinHash} is not null`.mapWith(Boolean),
        })
        .from(users)
        .where(eq(users.id, id))
        .get())!;
    }),

  update: criticalCommandAdminProcedure.input(updateUserInput).mutation(async ({ ctx, input }) => {
    const { id, ...updates } = input;
    const existing = await ctx.db
      .select()
      .from(users)
      .where(and(eq(users.id, id), eq(users.tenantId, ctx.tenantId)))
      .get();

    if (!existing) {
      throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
    }

    if (updates.email && updates.email !== existing.email) {
      const duplicate = await ctx.db
        .select()
        .from(users)
        .where(eq(users.email, updates.email))
        .get();
      if (duplicate) {
        throw new TRPCError({
          code: 'CONFLICT',
          message: 'A user with this email already exists',
        });
      }
    }

    if (existing.id === ctx.user!.id && updates.isActive === false) {
      throw new TRPCError({
        code: 'BAD_REQUEST',
        message: 'You cannot deactivate your own account',
      });
    }

    const now = new Date().toISOString();
    const updateData: Record<string, unknown> = { updatedAt: now };
    if (updates.email !== undefined) updateData.email = updates.email;
    if (updates.name !== undefined) updateData.name = updates.name;
    if (updates.role !== undefined) updateData.role = updates.role;
    if (updates.isActive !== undefined) updateData.isActive = updates.isActive;
    const actorId = ctx.user!.id;

    // only audit genuinely sensitive changes. Name/email edits
    // are bookkeeping; role escalation and disable/enable are security
    // events. Detecting change against the `existing` snapshot keeps the
    // audit timeline free of noise when an admin reopens the form and
    // saves without touching role/isActive.
    const roleChanged = updates.role !== undefined && updates.role !== existing.role;
    const activeChanged = updates.isActive !== undefined && updates.isActive !== existing.isActive;
    const shouldAudit = roleChanged || activeChanged;

    ctx.db.transaction(tx => {
      tx.update(users).set(updateData).where(eq(users.id, id)).run();

      if (shouldAudit) {
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId,
          action: 'user.update',
          resourceType: 'user',
          resourceId: id,
          // Snapshot ONLY the fields that actually changed so auditors
          // don't see spurious email/name noise next to a role escalation.
          before: {
            ...(roleChanged ? { role: existing.role } : {}),
            ...(activeChanged ? { isActive: existing.isActive } : {}),
          },
          after: {
            ...(roleChanged ? { role: updates.role } : {}),
            ...(activeChanged ? { isActive: updates.isActive } : {}),
          },
          metadata: {
            email: existing.email,
            ...(roleChanged ? { roleChanged: true } : {}),
            ...(activeChanged ? { activeChanged: true } : {}),
          },
        });
      }
    });

    await enqueueSync(ctx, {
      entityType: 'users',
      entityId: id,
      operation: 'update',
      data: { id, ...updateData },
    });

    return (await ctx.db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        name: users.name,
        role: users.role,
        isActive: users.isActive,
        createdAt: users.createdAt,
        updatedAt: users.updatedAt,
        hasPin: sql<boolean>`${users.staffPinHash} is not null`.mapWith(Boolean),
      })
      .from(users)
      .where(eq(users.id, id))
      .get())!;
  }),

  resetPassword: adminProcedure
    .use(
      // cap admin password resets at 10/hour per actor. Same
      // rationale as `users.create`: throttles credential spraying via a
      // compromised admin session.
      rateLimitFor({
        name: 'users.resetPassword',
        max: 10,
        windowMs: 60 * 60_000,
        keyBy: ['userId'],
      })
    )
    .input(resetUserPasswordInput)
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db
        .select()
        .from(users)
        .where(and(eq(users.id, input.id), eq(users.tenantId, ctx.tenantId)))
        .get();

      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const policy = resolvePasswordPolicySync(ctx.db, ctx.tenantId);
      assertPasswordMeetsPolicy(input.newPassword, policy);

      const now = new Date().toISOString();
      const passwordHash = await hashPasswordSecurely(input.newPassword);

      ctx.db.transaction(tx => {
        tx.update(users)
          .set({
            passwordHash,
            sessionVersion: sql`${users.sessionVersion} + 1`,
            updatedAt: now,
          })
          .where(and(eq(users.id, input.id), eq(users.tenantId, ctx.tenantId)))
          .run();
        recordPasswordChangedAt(tx, {
          userId: input.id,
          tenantId: ctx.tenantId,
          changedAt: now,
          // An admin resetting their own password chose it themselves.
          mustChange: policy.requireChangeAfterAdminSet && input.id !== ctx.user!.id,
        });
      });

      if (input.id === ctx.user!.id) {
        clearRefreshCookie(ctx.req, ctx.res);
      }

      await enqueueSync(ctx, {
        entityType: 'users',
        entityId: input.id,
        operation: 'update',
        data: { id: input.id, passwordReset: true, updatedAt: now },
      });

      return { success: true, id: input.id };
    }),

  setStaffPin: criticalCommandAdminProcedure
    .use(
      rateLimitFor({
        name: 'users.setStaffPin',
        max: 20,
        windowMs: 60 * 60_000,
        keyBy: ['userId'],
      })
    )
    .input(setUserStaffPinInput)
    .mutation(async ({ ctx, input }) => {
      const existing = await ctx.db
        .select({
          id: users.id,
          role: users.role,
          staffPinHash: users.staffPinHash,
        })
        .from(users)
        .where(and(eq(users.id, input.id), eq(users.tenantId, ctx.tenantId)))
        .get();

      if (!existing) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const wasConfigured = existing.staffPinHash !== null;
      const willBeConfigured = input.pin !== null;
      if (!wasConfigured && !willBeConfigured) {
        return { success: true, id: input.id, hasPin: false };
      }

      const staffPinHash = input.pin === null ? null : await hashStaffPin(input.pin);
      const now = new Date().toISOString();
      ctx.db.transaction(tx => {
        tx.update(users)
          .set({ staffPinHash, updatedAt: now })
          .where(and(eq(users.id, input.id), eq(users.tenantId, ctx.tenantId)))
          .run();
        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId: ctx.user!.id,
          action: 'user.pin.update',
          resourceType: 'user',
          resourceId: input.id,
          before: { configured: wasConfigured },
          after: { configured: willBeConfigured },
          metadata: { targetRole: existing.role },
        });
      });

      await enqueueSync(ctx, {
        entityType: 'users',
        entityId: input.id,
        operation: 'update',
        data: { id: input.id, staffPinUpdated: true, updatedAt: now },
      });

      return { success: true, id: input.id, hasPin: willBeConfigured };
    }),

  shopAssignments: adminProcedure.input(shopAssignmentsInput).query(async ({ ctx, input }) => {
    const conditions = [eq(userSiteAssignments.tenantId, ctx.tenantId)];
    if (input?.userId) {
      conditions.push(eq(userSiteAssignments.userId, input.userId));
    }

    const items = await ctx.db
      .select({
        id: userSiteAssignments.id,
        userId: userSiteAssignments.userId,
        siteId: userSiteAssignments.siteId,
        siteName: sites.name,
        isActive: userSiteAssignments.isActive,
        grantedBy: userSiteAssignments.grantedBy,
        grantedAt: userSiteAssignments.grantedAt,
        expiresAt: userSiteAssignments.expiresAt,
      })
      .from(userSiteAssignments)
      .innerJoin(
        sites,
        and(eq(userSiteAssignments.siteId, sites.id), eq(sites.tenantId, ctx.tenantId))
      )
      .where(and(...conditions))
      .orderBy(asc(sites.name))
      .all();

    return { items };
  }),

  assignShop: criticalCommandAdminProcedure
    .input(assignShopInput)
    .mutation(async ({ ctx, input }) => {
      const targetUser = await ctx.db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(and(eq(users.id, input.userId), eq(users.tenantId, ctx.tenantId)))
        .get();
      if (!targetUser) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const targetSite = await ctx.db
        .select({ id: sites.id, name: sites.name })
        .from(sites)
        .where(and(eq(sites.id, input.siteId), eq(sites.tenantId, ctx.tenantId)))
        .get();
      if (!targetSite) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Site not found' });
      }

      const now = new Date().toISOString();
      const expiresAt = input.expiresAt ?? null;
      const actorId = ctx.user!.id;

      const assignmentId = ctx.db.transaction(tx => {
        const existing = tx
          .select()
          .from(userSiteAssignments)
          .where(
            and(
              eq(userSiteAssignments.tenantId, ctx.tenantId),
              eq(userSiteAssignments.userId, input.userId),
              eq(userSiteAssignments.siteId, input.siteId)
            )
          )
          .get();

        const id = existing?.id ?? nanoid();
        if (existing) {
          tx.update(userSiteAssignments)
            .set({
              isActive: true,
              grantedBy: actorId,
              grantedAt: now,
              expiresAt,
            })
            .where(eq(userSiteAssignments.id, existing.id))
            .run();
        } else {
          tx.insert(userSiteAssignments)
            .values({
              id,
              tenantId: ctx.tenantId,
              userId: input.userId,
              siteId: input.siteId,
              isActive: true,
              grantedBy: actorId,
              grantedAt: now,
              expiresAt,
            })
            .run();
        }

        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId,
          action: 'user.site.assign',
          resourceType: 'user_site_assignment',
          resourceId: id,
          before: existing
            ? { isActive: existing.isActive, expiresAt: existing.expiresAt }
            : null,
          after: { userId: input.userId, siteId: input.siteId, isActive: true, expiresAt },
          metadata: { targetRole: targetUser.role },
        });

        return id;
      });

      return {
        id: assignmentId,
        userId: input.userId,
        siteId: input.siteId,
        siteName: targetSite.name,
        isActive: true,
        grantedBy: actorId,
        grantedAt: now,
        expiresAt,
      };
    }),

  revokeShop: criticalCommandAdminProcedure
    .input(revokeShopInput)
    .mutation(async ({ ctx, input }) => {
      const targetUser = await ctx.db
        .select({ id: users.id, role: users.role })
        .from(users)
        .where(and(eq(users.id, input.userId), eq(users.tenantId, ctx.tenantId)))
        .get();
      if (!targetUser) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'User not found' });
      }

      const targetSite = await ctx.db
        .select({ id: sites.id })
        .from(sites)
        .where(and(eq(sites.id, input.siteId), eq(sites.tenantId, ctx.tenantId)))
        .get();
      if (!targetSite) {
        throw new TRPCError({ code: 'NOT_FOUND', message: 'Site not found' });
      }

      const actorId = ctx.user!.id;

      ctx.db.transaction(tx => {
        const existing = tx
          .select()
          .from(userSiteAssignments)
          .where(
            and(
              eq(userSiteAssignments.tenantId, ctx.tenantId),
              eq(userSiteAssignments.userId, input.userId),
              eq(userSiteAssignments.siteId, input.siteId)
            )
          )
          .get();

        if (!existing) {
          throw new TRPCError({ code: 'NOT_FOUND', message: 'Shop assignment not found' });
        }

        tx.update(userSiteAssignments)
          .set({ isActive: false })
          .where(eq(userSiteAssignments.id, existing.id))
          .run();

        writeAuditLog({
          tx,
          tenantId: ctx.tenantId,
          actorId,
          action: 'user.site.revoke',
          resourceType: 'user_site_assignment',
          resourceId: existing.id,
          before: { isActive: existing.isActive, expiresAt: existing.expiresAt },
          after: { userId: input.userId, siteId: input.siteId, isActive: false },
          metadata: { targetRole: targetUser.role },
        });
      });

      return { success: true, userId: input.userId, siteId: input.siteId };
    }),
});
