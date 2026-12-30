import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createServer, type PuntovivoServer } from '../index.js';
import { getDatabase } from '../db/index.js';
import { auditLogs, tenants, users } from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import type { Context } from '../trpc/context.js';

let server: PuntovivoServer;
let tenantId: string;
let userId: string;

function buildContext(role: 'admin' | 'manager' | 'cashier'): Context {
  return {
    req: {
      server: server.app,
      headers: {},
      user: { userId, email: 'admin@localhost', role, tenantId },
      jwtVerify: async () => {},
    } as unknown as Context['req'],
    res: {} as unknown as Context['res'],
    db: getDatabase(),
    user: { id: userId, email: 'admin@localhost', role, tenantId },
    tenantId,
    siteId: null,
  };
}

describe('timeClockSettings', () => {
  beforeAll(async () => {
    server = await createServer({ dbPath: ':memory:', verbose: false });
    const admin = await getDatabase().select().from(users).where(eq(users.email, 'admin@localhost')).get();
    if (!admin) throw new Error('Expected seeded admin user');
    tenantId = admin.tenantId;
    userId = admin.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('defaults to OFF and allows only the owner to update the setting', async () => {
    const owner = appRouter.createCaller(buildContext('admin'));
    expect(await owner.timeClockSettings.get()).toMatchObject({
      requireTimeClock: false,
      defaults: { requireTimeClock: false },
    });
    await expect(
      appRouter.createCaller(buildContext('manager')).timeClockSettings.update({ requireTimeClock: true })
    ).rejects.toThrow();
    await expect(
      appRouter.createCaller(buildContext('cashier')).timeClockSettings.get()
    ).rejects.toThrow();
  });

  it('persists an owner update and audits the change', async () => {
    const owner = appRouter.createCaller(buildContext('admin'));
    expect(await owner.timeClockSettings.update({ requireTimeClock: true })).toEqual({
      requireTimeClock: true,
    });
    expect((await owner.timeClockSettings.get()).requireTimeClock).toBe(true);
    const audit = await getDatabase()
      .select()
      .from(auditLogs)
      .where(eq(auditLogs.action, 'time_clock.settings.update'))
      .get();
    expect(audit?.tenantId).toBe(tenantId);
    await owner.timeClockSettings.update({ requireTimeClock: false });
  });
});
