import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { createServer, type PuntovivoServer } from '../index.js';
import { getDatabase } from '../db/index.js';
import { companies, locations, sites, tenantLocaleSettings, tenants, users } from '../db/schema.js';
import { signAccessToken } from '../security/authTokens.js';
import { appRouter } from '../trpc/router.js';
import { createContext, type Context } from '../trpc/context.js';
import { openCashSession } from '../application/cash-sessions/openCashSession.js';

let server: PuntovivoServer;
let tenantId: string;
let userId: string;
let userSessionVersion: number;
let mainSiteId: string;
let warehouseSiteId: string;
let frontShelfLocationId: string;

async function createTestContext(siteIdHeader?: string): Promise<Context> {
  const db = getDatabase();
  const accessToken = signAccessToken(server.app, {
    id: userId,
    email: 'admin@localhost',
    role: 'admin',
    tenantId,
    sessionVersion: userSessionVersion,
  });
  const mockReq = {
    server: server.app,
    headers: {
      ...(siteIdHeader ? { 'x-site-id': siteIdHeader } : {}),
      authorization: `Bearer ${accessToken}`,
    },
  } as unknown as Context['req'];

  const mockRes = {} as unknown as Context['res'];
  const ctx = await createContext({
    req: mockReq,
    res: mockRes,
  });

  return {
    ...ctx,
    db,
    user: {
      id: userId,
      email: 'admin@localhost',
      role: 'admin',
      tenantId,
    },
    tenantId,
  };
}

describe('Sites tRPC Router', () => {
  beforeAll(async () => {
    server = await createServer({
      dbPath: ':memory:',
      verbose: false,
    });

    const db = getDatabase();

    const seededUser = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@localhost'))
      .get();
    if (!seededUser) {
      throw new Error('Expected seeded admin user');
    }

    userId = seededUser.id;
    tenantId = seededUser.tenantId;
    userSessionVersion = seededUser.sessionVersion;

    const company = await db.select().from(companies).where(eq(companies.tenantId, tenantId)).get();

    if (!company) {
      throw new Error('Expected seeded default company');
    }

    const mainSite = await db
      .select()
      .from(sites)
      .where(and(eq(sites.tenantId, tenantId), eq(sites.name, 'Main Site')))
      .get();

    if (!mainSite) {
      throw new Error('Expected seeded main site');
    }

    mainSiteId = mainSite.id;
    warehouseSiteId = nanoid();
    frontShelfLocationId = nanoid();

    await db.insert(sites).values({
      id: warehouseSiteId,
      tenantId,
      companyId: company.id,
      name: 'Warehouse',
      address: 'Warehouse address',
      phone: '1111111111',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    await db.insert(locations).values({
      id: frontShelfLocationId,
      tenantId,
      code: 'A-01',
      name: 'Front Shelf',
      description: 'Main retail shelf',
      isActive: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
  });

  afterAll(async () => {
    await server.close();
  });

  it('lists active tenant sites ordered by name', async () => {
    const caller = appRouter.createCaller(await createTestContext());

    const result = await caller.sites.list();

    expect(result.items.map(site => site.name)).toEqual(['Main Site', 'Warehouse']);
  });

  it('reflects the selected active site from context', async () => {
    const caller = appRouter.createCaller(await createTestContext(warehouseSiteId));

    const result = await caller.sites.list();

    expect(result.activeSiteId).toBe(warehouseSiteId);
    expect(result.items.some(site => site.id === warehouseSiteId)).toBe(true);
  });

  it('falls back to the default active site when no site is provided', async () => {
    const caller = appRouter.createCaller(await createTestContext());

    const result = await caller.sites.list();

    expect(result.activeSiteId).toBe(mainSiteId);
  });

  it('leaves the request without a site when the header names another tenant site', async () => {
    const db = getDatabase();
    const foreignTenantId = nanoid();
    const foreignCompanyId = nanoid();
    const foreignSiteId = nanoid();
    const now = new Date().toISOString();
    await db.insert(tenants).values({
      id: foreignTenantId,
      name: 'Foreign header tenant',
      slug: `foreign-header-${foreignTenantId}`,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(companies).values({
      id: foreignCompanyId,
      tenantId: foreignTenantId,
      name: 'Foreign header company',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(sites).values({
      id: foreignSiteId,
      tenantId: foreignTenantId,
      companyId: foreignCompanyId,
      name: 'Foreign header site',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    try {
      // Never swapped for this tenant's first active site: writes keyed on the
      // request site must fail instead of landing where nobody selected.
      const context = await createTestContext(foreignSiteId);
      expect(context.siteId).toBeNull();
      const result = await appRouter.createCaller(context).sites.list();
      expect(result.activeSiteId).toBeNull();
    } finally {
      await db.delete(sites).where(eq(sites.id, foreignSiteId));
      await db.delete(companies).where(eq(companies.id, foreignCompanyId));
      await db.delete(tenants).where(eq(tenants.id, foreignTenantId));
    }
  });

  it('leaves the request without a site when the header names an inactive tenant site', async () => {
    const db = getDatabase();
    const mainSite = await db.select().from(sites).where(eq(sites.id, mainSiteId)).get();
    const closedSiteId = nanoid();
    const now = new Date().toISOString();
    await db.insert(sites).values({
      id: closedSiteId,
      tenantId,
      companyId: mainSite!.companyId,
      name: 'Closed branch',
      isActive: false,
      createdAt: now,
      updatedAt: now,
    });

    try {
      const context = await createTestContext(closedSiteId);
      expect(context.siteId).toBeNull();
    } finally {
      await db.delete(sites).where(eq(sites.id, closedSiteId));
    }
  });

  it('creates, updates, filters, and deletes an unreferenced site', async () => {
    const caller = appRouter.createCaller(await createTestContext());
    const db = getDatabase();
    const company = await db.select().from(companies).where(eq(companies.tenantId, tenantId)).get();

    if (!company) {
      throw new Error('Expected seeded company');
    }

    const created = await caller.sites.create({
      companyId: company.id,
      name: 'Back Office',
      siteType: 'shop',
      siteCode: 'BACKOFFICE',
      address: 'Office block',
      phone: '2222222222',
      isActive: true,
    });

    expect(created.name).toBe('Back Office');
    expect(created).toMatchObject({ siteType: 'shop', siteCode: 'BACKOFFICE' });

    const filtered = await caller.sites.list({ search: 'Back', isActive: true });
    expect(filtered.items.some(site => site.id === created.id)).toBe(true);

    const updated = await caller.sites.update({
      id: created.id,
      name: 'Back Office Updated',
      isActive: false,
    });

    expect(updated.name).toBe('Back Office Updated');
    expect(updated.isActive).toBe(false);

    const inactive = await caller.sites.list({ isActive: false });
    expect(inactive.items.some(site => site.id === created.id)).toBe(true);

    const removed = await caller.sites.delete({ id: created.id });
    expect(removed.success).toBe(true);
  });

  it('rejects duplicate site codes case-insensitively', async () => {
    const caller = appRouter.createCaller(await createTestContext());
    const company = await getDatabase()
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.tenantId, tenantId))
      .get();
    if (!company) throw new Error('Expected seeded company');

    await caller.sites.create({
      companyId: company.id,
      name: 'Code One',
      siteType: 'shop',
      siteCode: 'DUPLICATE-1',
      isActive: true,
    });
    await expect(
      caller.sites.create({
        companyId: company.id,
        name: 'Code Two',
        siteType: 'factory',
        siteCode: 'duplicate-1',
        isActive: true,
      })
    ).rejects.toMatchObject({ code: 'CONFLICT' });
  });

  it('rejects opening a cash session at an inactive site', async () => {
    const caller = appRouter.createCaller(await createTestContext());
    const company = await getDatabase()
      .select({ id: companies.id })
      .from(companies)
      .where(eq(companies.tenantId, tenantId))
      .get();
    if (!company) throw new Error('Expected seeded company');
    const inactive = await caller.sites.create({
      companyId: company.id,
      name: 'Inactive Bakery Site',
      siteType: 'factory',
      siteCode: `INACTIVE-${nanoid(6)}`,
      isActive: false,
    });
    const inactiveContext = await createTestContext(inactive.id);
    expect(inactiveContext.siteId).toBeNull();

    await expect(
      openCashSession(
        {
          db: getDatabase(),
          tenantId,
          siteId: inactiveContext.siteId,
          user: { id: userId, role: 'admin' },
        },
        { registerName: 'Main register', openingFloat: 0, denominations: [] }
      )
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('initializes four bakery sites and Ethiopia locale idempotently without replacing old sites', async () => {
    const caller = appRouter.createCaller(await createTestContext());
    const db = getDatabase();
    const original = await db
      .select()
      .from(sites)
      .where(and(eq(sites.tenantId, tenantId), eq(sites.name, 'Main Site')))
      .get();
    if (!original) throw new Error('Expected original Main Site');
    const beforeSetup = await db.select().from(sites).where(eq(sites.tenantId, tenantId)).all();

    await caller.sites.initializeBakeryDefaults();
    const afterFirstSetup = await db.select().from(sites).where(eq(sites.tenantId, tenantId)).all();
    expect(afterFirstSetup).toHaveLength(beforeSetup.length + 4);
    expect(afterFirstSetup.find(site => site.id === original.id)).toMatchObject({
      name: 'Main Site',
      siteType: null,
      siteCode: null,
    });
    expect(afterFirstSetup.filter(site => site.siteCode)).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ siteCode: 'MAIN', siteType: 'factory' }),
        expect.objectContaining({ siteCode: 'SHOP1', siteType: 'shop' }),
        expect.objectContaining({ siteCode: 'SHOP2', siteType: 'shop' }),
        expect.objectContaining({ siteCode: 'SHOP3', siteType: 'shop' }),
      ])
    );

    await caller.sites.initializeBakeryDefaults();
    const afterSecondSetup = await db.select().from(sites).where(eq(sites.tenantId, tenantId)).all();
    expect(afterSecondSetup).toHaveLength(beforeSetup.length + 4);
    expect(
      await db
        .select({ countryCode: tenantLocaleSettings.countryCode })
        .from(tenantLocaleSettings)
        .where(eq(tenantLocaleSettings.tenantId, tenantId))
        .get()
    ).toMatchObject({ countryCode: 'ET' });
    expect(await db.select({ currency: tenants.defaultCurrencyCode }).from(tenants).where(eq(tenants.id, tenantId)).get()).toMatchObject({ currency: 'ETB' });
  });

  it('assigns tenant locations to a site and exposes the count in site listings', async () => {
    const caller = appRouter.createCaller(await createTestContext());

    const replaced = await caller.sites.replaceLocationAssignments({
      siteId: warehouseSiteId,
      locationIds: [frontShelfLocationId],
    });

    expect(replaced.success).toBe(true);
    expect(replaced.locationIds).toEqual([frontShelfLocationId]);

    const assignments = await caller.sites.listLocationAssignments({ siteId: warehouseSiteId });
    expect(assignments.locationIds).toEqual([frontShelfLocationId]);
    expect(assignments.items[0]?.name).toBe('Front Shelf');

    const listed = await caller.sites.list({ includeInactive: true });
    const warehouse = listed.items.find(site => site.id === warehouseSiteId);
    expect(warehouse?.assignedLocationCount).toBe(1);
  });

  it('blocks deleting a site while it still has assigned locations', async () => {
    const caller = appRouter.createCaller(await createTestContext());

    await expect(caller.sites.delete({ id: warehouseSiteId })).rejects.toMatchObject({
      code: 'BAD_REQUEST',
      message: 'Site has assigned locations. Remove them before deleting the site.',
    });
  });
});
