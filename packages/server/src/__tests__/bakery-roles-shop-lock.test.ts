import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { TRPCError } from '@trpc/server';
import { nanoid } from 'nanoid';
import { createServer, type PuntovivoServer } from '../index.js';
import { getDatabase } from '../db/index.js';
import {
  companies,
  inventoryTransformationRecipes,
  products,
  sites,
  tenants,
  userSiteAssignments,
  users,
} from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import { createContext, type Context } from '../trpc/context.js';
import { makeEnvelopeHeadersProxy } from './utils/criticalCommandFixture.js';
import { registerDevice as registerDeviceService } from '../services/devices/devicesService.js';
import { signAccessToken } from '../security/authTokens.js';
import type { UserRole } from '@puntovivo/shared/roles';

const FORBIDDEN_FACTORY_KEYS = ['cost', 'price', 'value', 'amount', 'total', 'margin', 'profit'];

function assertNoFinancialKeys(payload: unknown, path = 'root'): void {
  if (Array.isArray(payload)) {
    payload.forEach((item, index) => assertNoFinancialKeys(item, `${path}[${index}]`));
    return;
  }
  if (payload !== null && typeof payload === 'object') {
    for (const [key, value] of Object.entries(payload as Record<string, unknown>)) {
      const lower = key.toLowerCase();
      for (const forbidden of FORBIDDEN_FACTORY_KEYS) {
        if (lower.includes(forbidden)) {
          throw new Error(
            `Forbidden financial key "${key}" (matched "${forbidden}") found at ${path}.${key}`
          );
        }
      }
      assertNoFinancialKeys(value, `${path}.${key}`);
    }
  }
}

let server: PuntovivoServer;
let tenantId: string;
let otherTenantId: string;
let adminUserId: string;
let shopAId: string;
let shopBId: string;
let otherTenantSiteId: string;
let otherTenantUserId: string;
let cashierUserId: string;
let accountantUserId: string;
let factoryStaffUserId: string;
let unassignedUserId: string;
let productId: string;
let testDeviceId: string;

function makeCtx(
  userId: string,
  role: Context['user'] extends infer U ? (U extends { role: infer R } ? R : never) : never,
  siteId: string | null = shopAId
): Context {
  const db = getDatabase();
  const mockReq = {
    server: server.app,
    headers: makeEnvelopeHeadersProxy({
      getDeviceId: () => testDeviceId,
      getSiteId: () => siteId,
    }),
    user: {
      userId,
      email: `${userId}@localhost`,
      role,
      tenantId,
    },
    jwtVerify: async () => {},
  } as unknown as Context['req'];

  return {
    req: mockReq,
    res: {} as Context['res'],
    db,
    user: {
      id: userId,
      email: `${userId}@localhost`,
      role,
      tenantId,
    },
    tenantId,
    siteId,
  };
}

async function runCreateContext(userId: string, role: UserRole, xSiteId?: string) {
  const db = getDatabase();
  const row = await db.select({ email: users.email }).from(users).where(eq(users.id, userId)).get();
  const token = signAccessToken(server.app, {
    id: userId,
    email: row?.email ?? `${userId}@localhost`,
    role,
    tenantId,
    sessionVersion: 1,
  });
  const mockReq: Record<string, unknown> = {
    server: server.app,
    headers: {
      authorization: `Bearer ${token}`,
      ...(xSiteId ? { 'x-site-id': xSiteId } : {}),
    },
    cookies: {},
  };

  return createContext({
    req: mockReq as unknown as Context['req'],
    res: {} as Context['res'],
  });
}

describe('Bakery roles and shop lock', () => {
  beforeAll(async () => {
    server = await createServer({
      dbPath: ':memory:',
      verbose: false,
    });

    const db = getDatabase();
    const seededAdmin = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@localhost'))
      .get();
    if (!seededAdmin) throw new Error('Expected seeded admin');

    tenantId = seededAdmin.tenantId;
    adminUserId = seededAdmin.id;

    const device = await registerDeviceService(db, {
      tenantId,
      userId: adminUserId,
      kind: 'web',
      name: 'Bakery Roles Test POS',
    });
    testDeviceId = device.deviceId;

    const company = await db
      .select()
      .from(companies)
      .where(eq(companies.tenantId, tenantId))
      .get();
    if (!company) throw new Error('Expected seeded company');

    const now = new Date().toISOString();
    const existingSites = await db.select().from(sites).where(eq(sites.tenantId, tenantId)).all();
    shopAId = existingSites[0]!.id;
    shopBId = `site-b-${nanoid(6)}`;
    await db.insert(sites).values({
      id: shopBId,
      tenantId,
      companyId: company.id,
      name: 'Shop B',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    // Other tenant for cross-tenant isolation tests
    otherTenantId = `tenant-other-${nanoid(6)}`;
    const otherCompanyId = `comp-other-${nanoid(6)}`;
    otherTenantSiteId = `site-other-${nanoid(6)}`;
    otherTenantUserId = `user-other-${nanoid(6)}`;
    await db.insert(tenants).values({
      id: otherTenantId,
      name: 'Other Bakery',
      slug: `other-${nanoid(6)}`,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(companies).values({
      id: otherCompanyId,
      tenantId: otherTenantId,
      name: 'Other Co',
      taxId: '999999999',
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(sites).values({
      id: otherTenantSiteId,
      tenantId: otherTenantId,
      companyId: otherCompanyId,
      name: 'Other Site',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });
    await db.insert(users).values({
      id: otherTenantUserId,
      tenantId: otherTenantId,
      email: `other-${nanoid(4)}@localhost`,
      name: 'Other User',
      passwordHash: 'not-used',
      role: 'cashier',
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    // Bakery roles users
    cashierUserId = `cashier-${nanoid(6)}`;
    accountantUserId = `accountant-${nanoid(6)}`;
    factoryStaffUserId = `factory-${nanoid(6)}`;
    unassignedUserId = `unassigned-${nanoid(6)}`;

    await db.insert(users).values([
      {
        id: cashierUserId,
        tenantId,
        email: `cashier-${nanoid(4)}@localhost`,
        name: 'Shop A Cashier',
        passwordHash: 'not-used',
        role: 'cashier',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: accountantUserId,
        tenantId,
        email: `accountant-${nanoid(4)}@localhost`,
        name: 'Bakery Accountant',
        passwordHash: 'not-used',
        role: 'accountant',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: factoryStaffUserId,
        tenantId,
        email: `factory-${nanoid(4)}@localhost`,
        name: 'Factory Baker',
        passwordHash: 'not-used',
        role: 'factory_staff',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: unassignedUserId,
        tenantId,
        email: `unassigned-${nanoid(4)}@localhost`,
        name: 'Unassigned Staff',
        passwordHash: 'not-used',
        role: 'cashier',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      },
    ]);

    // Assign cashier, accountant, factory_staff to Shop A only
    await db.insert(userSiteAssignments).values([
      {
        id: nanoid(),
        tenantId,
        userId: cashierUserId,
        siteId: shopAId,
        isActive: true,
        grantedBy: adminUserId,
        grantedAt: now,
        expiresAt: null,
      },
      {
        id: nanoid(),
        tenantId,
        userId: accountantUserId,
        siteId: shopAId,
        isActive: true,
        grantedBy: adminUserId,
        grantedAt: now,
        expiresAt: null,
      },
      {
        id: nanoid(),
        tenantId,
        userId: factoryStaffUserId,
        siteId: shopAId,
        isActive: true,
        grantedBy: adminUserId,
        grantedAt: now,
        expiresAt: null,
      },
    ]);

    // Product for stock / factory_staff tests
    productId = `prod-${nanoid(6)}`;
    await db.insert(products).values({
      id: productId,
      tenantId,
      name: 'Baguette',
      sku: `BAG-${nanoid(4)}`,
      price: 25,
      initialCost: 10,
      minStock: 5,
      tracksStock: true,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    });

    await db.insert(inventoryTransformationRecipes).values({
      id: `recipe-${nanoid(6)}`,
      tenantId,
      siteId: shopAId,
      name: 'Morning Bread',
      kind: 'recipe',
      isActive: true,
      createdBy: adminUserId,
      createdAt: now,
      updatedAt: now,
    });
  });

  afterAll(async () => {
    await server.close();
  });

  it('rejects cashier of Shop A when requesting Shop B', async () => {
    const allowedCtx = await runCreateContext(cashierUserId, 'cashier', shopAId);
    expect(allowedCtx.siteId).toBe(shopAId);

    await expect(runCreateContext(cashierUserId, 'cashier', shopBId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('handles temporary shop grant and rejects after expiry', async () => {
    const db = getDatabase();
    const adminCaller = appRouter.createCaller(makeCtx(adminUserId, 'admin', shopAId));

    const future = new Date(Date.now() + 60 * 60 * 1000).toISOString();
    await adminCaller.users.assignShop({
      userId: cashierUserId,
      siteId: shopBId,
      expiresAt: future,
    });

    const activeCtx = await runCreateContext(cashierUserId, 'cashier', shopBId);
    expect(activeCtx.siteId).toBe(shopBId);

    // Expire the grant using past timestamp
    const past = new Date(Date.now() - 60 * 1000).toISOString();
    await db
      .update(userSiteAssignments)
      .set({ expiresAt: past })
      .where(eq(userSiteAssignments.siteId, shopBId))
      .run();

    await expect(runCreateContext(cashierUserId, 'cashier', shopBId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('allows accountant to read reports and tax endpoints, and rejects all write mutations with 403', async () => {
    const caller = appRouter.createCaller(makeCtx(accountantUserId, 'accountant', shopAId));

    const cash = await caller.reports.cash.reconciliation({ limit: 10 });
    expect(cash).toBeDefined();

    const profit = await caller.reports.profit.margin({
      fromDay: '2026-01-01',
      toDay: '2026-01-02',
      limit: 10,
    });
    expect(profit).toBeDefined();

    const accountingSettings = await caller.reports.accounting.settings();
    expect(accountingSettings).toBeDefined();

    const vatList = await caller.vatRates.list({ page: 1, perPage: 10 });
    expect(vatList).toBeDefined();

    await expect(
      caller.reports.dayClose.signOff({ date: '2026-01-01', attestationAccepted: true })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(
      caller.reports.accounting.updateAccounts({
        paymentMethods: {
          cash: '110505',
          card: '111005',
          transfer: '111005',
          credit: '130505',
          other: '110505',
        },
        income: '413595',
        iva: '240802',
        inc: '246205',
        tips: '238095',
        receivable: '130505',
        storeCredit: '280505',
        loyalty: '280505',
        refunds: '417595',
        rounding: '429581',
      })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(
      caller.vatRates.create({ name: 'Test VAT', rate: 15, isActive: true })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
  });

  it('returns only allow-listed fields to factory_staff with zero financial keys', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));

    const stock = await caller.inventory.listStock({ page: 1, perPage: 20 });
    assertNoFinancialKeys(stock, 'listStock');
    expect(stock.items.length).toBeGreaterThan(0);

    const balances = await caller.inventory.listBalancesBySite({ siteId: shopAId });
    assertNoFinancialKeys(balances, 'listBalancesBySite');

    const oneStock = await caller.inventory.productStock({ productId });
    assertNoFinancialKeys(oneStock, 'productStock');

    const transformations = await caller.inventoryTransformations.list({
      page: 1,
      perPage: 10,
      siteId: shopAId,
    });
    assertNoFinancialKeys(transformations, 'inventoryTransformations.list');

    // products reads keep the factory inventory/transformations screen working
    // while stripping every financial and supplier key
    const prodList = await caller.products.list({ page: 1, perPage: 20 });
    assertNoFinancialKeys(prodList.items, 'products.list.items');
    expect(prodList.items.length).toBeGreaterThan(0);
    expect('providerId' in prodList.items[0]!).toBe(false);
    expect('providerName' in prodList.items[0]!).toBe(false);

    const prodById = await caller.products.getById({ id: productId });
    assertNoFinancialKeys(prodById, 'products.getById');
    expect('providerId' in prodById).toBe(false);

    const prodSearch = await caller.products.search({ q: 'Bread', limit: 10 });
    assertNoFinancialKeys(prodSearch, 'products.search');

    const prodBarcode = await caller.products.lookupByBarcode({ barcode: 'NO-SUCH-BARCODE' });
    expect(prodBarcode).toBeNull();

    // factory_staff cannot call sales, providers, customers, cashSessions, topSelling, or report endpoints
    await expect(
      caller.products.topSelling({ siteId: shopAId, days: 30, limit: 10 })
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(caller.sales.list({ page: 1, perPage: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(caller.sales.getById({ id: 'sale-1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    await expect(caller.providers.list({ page: 1, perPage: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(caller.providers.getById({ id: 'prov-1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(caller.providers.search({ q: 'Flour', limit: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });

    await expect(caller.customers.list({ page: 1, perPage: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
    await expect(caller.cashSessions.pace()).rejects.toMatchObject({ code: 'FORBIDDEN' });

    await expect(caller.reports.profit.margin({ fromDay: '2026-01-01', toDay: '2026-01-02', limit: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('keeps products.list safe for factory_staff', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    const result = await caller.products.list({ page: 1, perPage: 20 });
    expect(result.items.length).toBeGreaterThan(0);
    assertNoFinancialKeys(result.items, 'products.list.items');
    expect(result.items[0]).not.toHaveProperty('providerId');
    expect(result.items[0]).not.toHaveProperty('providerName');
  });

  it('keeps products.getById safe for factory_staff', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    const result = await caller.products.getById({ id: productId });
    assertNoFinancialKeys(result, 'products.getById');
    expect(result).not.toHaveProperty('providerId');
  });

  it('keeps products.search safe for factory_staff', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    const result = await caller.products.search({ q: 'Bread', limit: 10 });
    assertNoFinancialKeys(result, 'products.search');
  });

  it('keeps products.lookupByBarcode safe for factory_staff', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.products.lookupByBarcode({ barcode: 'NO-SUCH-BARCODE' })).resolves.toBeNull();
  });

  it('denies factory_staff access to sales.list', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.sales.list({ page: 1, perPage: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('denies factory_staff access to sales.getById', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.sales.getById({ id: 'sale-1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('denies factory_staff access to providers.list', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.providers.list({ page: 1, perPage: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('denies factory_staff access to providers.getById', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.providers.getById({ id: 'prov-1' })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('denies factory_staff access to providers.search', async () => {
    const caller = appRouter.createCaller(makeCtx(factoryStaffUserId, 'factory_staff', shopAId));
    await expect(caller.providers.search({ q: 'Flour', limit: 10 })).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('rejects a user with no assigned shop with 403 and no crash, and supports assigning on users.create', async () => {
    await expect(runCreateContext(unassignedUserId, 'cashier')).rejects.toThrow(TRPCError);
    await expect(runCreateContext(unassignedUserId, 'cashier')).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'No shop assigned, ask the owner',
    });

    const adminCaller = appRouter.createCaller(makeCtx(adminUserId, 'admin', shopAId));
    const created = await adminCaller.users.create({
      email: `new-baker-${nanoid(4)}@bakery.test`,
      name: 'New Baker',
      password: 'BakeryPassword123!',
      role: 'factory_staff',
      isActive: true,
      siteIds: [shopAId],
    });

    const newCtx = await runCreateContext(created.id, 'factory_staff');
    expect(newCtx.siteId).toBe(shopAId);
  });

  it('enforces tenant isolation on assignShop and revokeShop', async () => {
    const adminCaller = appRouter.createCaller(makeCtx(adminUserId, 'admin', shopAId));

    await expect(
      adminCaller.users.assignShop({
        userId: otherTenantUserId,
        siteId: shopAId,
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(
      adminCaller.users.assignShop({
        userId: cashierUserId,
        siteId: otherTenantSiteId,
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });

    await expect(
      adminCaller.users.revokeShop({
        userId: otherTenantUserId,
        siteId: shopAId,
      })
    ).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('resolves the remaining assigned shop when a revoked shop is no longer requested', async () => {
    const adminCaller = appRouter.createCaller(makeCtx(adminUserId, 'admin', shopAId));
    const switchedUserId = `user-switch-${nanoid(6)}`;
    const db = getDatabase();
    const now = new Date().toISOString();
    db.insert(users)
      .values({
        id: switchedUserId,
        tenantId,
        email: `${switchedUserId}@bakery.test`,
        name: 'Switched Cashier',
        passwordHash: 'hash',
        role: 'cashier',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    await adminCaller.users.assignShop({ userId: switchedUserId, siteId: shopAId });
    await adminCaller.users.assignShop({ userId: switchedUserId, siteId: shopBId });
    await adminCaller.users.revokeShop({ userId: switchedUserId, siteId: shopAId });

    await expect(runCreateContext(switchedUserId, 'cashier', shopAId)).rejects.toMatchObject({
      code: 'FORBIDDEN',
      message: 'You are not assigned to this shop',
    });

    const fallbackCtx = await runCreateContext(switchedUserId, 'cashier', undefined);
    expect(fallbackCtx.siteId).toBe(shopBId);
  });
});
