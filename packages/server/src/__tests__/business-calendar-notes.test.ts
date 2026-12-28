import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { createServer, type PuntovivoServer } from '../index.js';
import { getDatabase } from '../db/index.js';
import { businessCalendarNotes, users } from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import type { Context } from '../trpc/context.js';

let server: PuntovivoServer;
let tenantId: string;
let userId: string;

function caller(role: 'admin' | 'cashier') {
  const db = getDatabase();
  const context: Context = {
    req: {
      server: server.app,
      headers: {},
      user: { userId, email: 'admin@localhost', role, tenantId },
      jwtVerify: async () => {},
    } as unknown as Context['req'],
    res: {} as Context['res'],
    db,
    user: { id: userId, email: 'admin@localhost', role, tenantId },
    tenantId,
    siteId: null,
  };
  return appRouter.createCaller(context);
}

describe('business calendar notes', () => {
  beforeAll(async () => {
    server = await createServer({ dbPath: ':memory:', verbose: false });
    const seeded = await getDatabase()
      .select({ id: users.id, tenantId: users.tenantId })
      .from(users)
      .where(eq(users.email, 'admin@localhost'))
      .get();
    if (!seeded) throw new Error('Expected seeded owner');
    tenantId = seeded.tenantId;
    userId = seeded.id;
  });

  afterAll(async () => {
    await server.close();
  });

  it('lets the owner manage notes and denies a cashier', async () => {
    const owner = caller('admin');
    const cashier = caller('cashier');
    const created = await owner.businessCalendarNotes.create({
      kind: 'holiday',
      title: 'Meskel',
      note: 'Expected demand may change.',
    });
    expect(created).toMatchObject({ tenantId, kind: 'holiday', title: 'Meskel' });
    expect(await owner.businessCalendarNotes.list()).toContainEqual(
      expect.objectContaining({ id: created.id })
    );

    await expect(cashier.businessCalendarNotes.list()).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(
      cashier.businessCalendarNotes.create({ kind: 'season', title: 'Rainy season' })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await owner.businessCalendarNotes.update({ id: created.id, title: 'Meskel season note' });
    expect(
      await getDatabase()
        .select({ title: businessCalendarNotes.title })
        .from(businessCalendarNotes)
        .where(eq(businessCalendarNotes.id, created.id))
        .get()
    ).toEqual({ title: 'Meskel season note' });
    await owner.businessCalendarNotes.delete({ id: created.id });
    expect(
      await getDatabase()
        .select({ id: businessCalendarNotes.id })
        .from(businessCalendarNotes)
        .where(eq(businessCalendarNotes.id, created.id))
        .get()
    ).toBeUndefined();
  });
});
