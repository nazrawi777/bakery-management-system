import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { createServer, type PuntovivoServer } from '../index.js';
import { getDatabase } from '../db/index.js';
import {
  customers,
  inventoryBalances,
  managerApprovalRequests,
  products,
  sites,
  units,
  unitXProduct,
  userSiteAssignments,
  users,
} from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import type { Context } from '../trpc/context.js';
import { makeEnvelopeHeadersProxy } from './utils/criticalCommandFixture.js';
import { registerDevice as registerDeviceService } from '../services/devices/devicesService.js';

let server: PuntovivoServer;
let tenantId: string;
let siteId: string;
let otherSiteId: string;
let adminId: string;
let supervisorId: string;
let cashierId: string;
let productId: string;
let unitId: string;
let customerId: string;
let testDeviceId: string;

const SUPERVISOR_PIN = '482913';

function makeCtx(
  userId: string,
  role: 'shop_supervisor' | 'cashier' | 'manager' | 'admin',
  ctxSiteId: string = siteId
): Context {
  const db = getDatabase();
  const mockReq = {
    server: server.app,
    headers: makeEnvelopeHeadersProxy({
      getDeviceId: () => testDeviceId,
      getSiteId: () => ctxSiteId,
    }),
    user: { userId, email: `${userId}@localhost`, role, tenantId },
    jwtVerify: async () => {},
  } as unknown as Context['req'];

  return {
    req: mockReq,
    res: {} as Context['res'],
    db,
    user: { id: userId, email: `${userId}@localhost`, role, tenantId },
    tenantId,
    siteId: ctxSiteId,
  };
}

describe('shop_supervisor checkout approval enforcement', () => {
  beforeAll(async () => {
    server = await createServer({ dbPath: ':memory:', verbose: false });
    const db = getDatabase();
    const now = new Date().toISOString();

    const seededAdmin = await db
      .select()
      .from(users)
      .where(eq(users.email, 'admin@localhost'))
      .get();
    if (!seededAdmin) throw new Error('Expected seeded admin');

    adminId = seededAdmin.id;
    tenantId = seededAdmin.tenantId;
    const existingSites = await db.select().from(sites).where(eq(sites.tenantId, tenantId)).all();
    siteId = existingSites[0]!.id;

    otherSiteId = `site-other-${nanoid(6)}`;
    supervisorId = `user-sup-${nanoid(6)}`;
    cashierId = `user-cash-${nanoid(6)}`;
    unitId = `unit-sup-${nanoid(6)}`;
    productId = `prod-sup-${nanoid(6)}`;
    customerId = `cust-sup-${nanoid(6)}`;

    db.insert(sites)
      .values({
        id: otherSiteId,
        tenantId,
        companyId: existingSites[0]!.companyId,
        name: 'Other Bakery Branch',
        siteCode: `OTH-${nanoid(4)}`,
        siteType: 'shop',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(users)
      .values({
        id: supervisorId,
        tenantId,
        email: `${supervisorId}@bakery.test`,
        name: 'Shop Supervisor',
        passwordHash: 'hash',
        role: 'shop_supervisor',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(users)
      .values({
        id: cashierId,
        tenantId,
        email: `${cashierId}@bakery.test`,
        name: 'Shop Cashier',
        passwordHash: 'hash',
        role: 'cashier',
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(userSiteAssignments)
      .values({
        id: `usa-${nanoid(6)}`,
        tenantId,
        userId: supervisorId,
        siteId,
        isActive: true,
        grantedAt: now,
      })
      .run();
    db.insert(units)
      .values({ id: unitId, tenantId, name: 'Unit', abbreviation: 'u', isActive: true, createdAt: now, updatedAt: now })
      .run();
    db.insert(products)
      .values({
        id: productId,
        tenantId,
        name: 'Croissant',
        sku: `CRO-${nanoid(4)}`,
        price: 10,
        initialCost: 5,
        minStock: 2,
        tracksStock: true,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(unitXProduct)
      .values({
        id: `uxp-${nanoid(6)}`,
        productId,
        unitId,
        equivalence: 1,
        price: 10,
        isBase: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    db.insert(inventoryBalances)
      .values({
        id: `bal-${nanoid(6)}`,
        tenantId,
        siteId,
        productId,
        onHand: 50,
        updatedAt: now,
      })
      .run();
    db.insert(customers)
      .values({
        id: customerId,
        tenantId,
        name: 'Regular Customer',
        creditLimit: 1000,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      })
      .run();

    testDeviceId = (
      await registerDeviceService(db, {
        tenantId,
        userId: seededAdmin.id,
        kind: 'web',
        name: 'Supervisor Approval Test POS',
      })
    ).deviceId;

    // Open a cash session for the supervisor so sales.create reaches approval enforcement
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    await supCaller.cashSessions.open({
      openingFloat: 0,
      registerName: 'Register 1',
    });
  });

  afterAll(async () => {
    await server?.close();
  });

  it('does not require sale_discount approval for shop_supervisor on evaluateCheckout', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    const evaluation = await supCaller.lossPrevention.evaluateCheckout({
      items: [{ productId, unitId, quantity: 1, unitPrice: 10, discount: 30 }],
      discountAmount: 3,
      priceTier: 1,
    });
    expect(evaluation.requiredActions).not.toContain('sale_discount');
  });

  it('does not require sale_price_override approval for shop_supervisor on evaluateCheckout', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    const evaluation = await supCaller.lossPrevention.evaluateCheckout({
      items: [{ productId, unitId, quantity: 1, unitPrice: 7, discount: 0 }],
      discountAmount: 0,
      priceTier: 1,
    });
    expect(evaluation.requiredActions).not.toContain('sale_price_override');
  });

  it('allows a 30% discount sale by shop_supervisor without approval', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    const sale = await supCaller.sales.create({
      items: [{ productId, unitId, quantity: 1, unitPrice: 10, discount: 30 }],
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
      amountReceived: 7,
      discountAmount: 0,
    });
    expect(sale.status).toBe('completed');
    expect(sale.total).toBe(7);
  });

  it('allows a credit sale by shop_supervisor without approval', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    const sale = await supCaller.sales.create({
      customerId,
      items: [{ productId, unitId, quantity: 1, unitPrice: 10, discount: 0 }],
      paymentMethod: 'credit',
      paymentStatus: 'pending',
      status: 'completed',
      amountReceived: 0,
      discountAmount: 0,
    });
    expect(sale.status).toBe('completed');
    expect(sale.paymentMethod).toBe('credit');
  });

  it('allows a price override sale by shop_supervisor without approval', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    const sale = await supCaller.sales.create({
      items: [{ productId, unitId, quantity: 1, unitPrice: 6, discount: 0 }],
      paymentMethod: 'cash',
      paymentStatus: 'paid',
      status: 'completed',
      amountReceived: 6,
      discountAmount: 0,
    });
    expect(sale.status).toBe('completed');
    expect(sale.total).toBe(6);
  });

  it('rejects amountReceived above 1,000,000 on sales.create', async () => {
    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor'));
    await expect(
      supCaller.sales.create({
        items: [{ productId, unitId, quantity: 1, unitPrice: 10, discount: 0 }],
        paymentMethod: 'cash',
        paymentStatus: 'paid',
        status: 'completed',
        amountReceived: 1_000_001,
        discountAmount: 0,
      })
    ).rejects.toMatchObject({ code: 'BAD_REQUEST' });
  });

  it('allows shop_supervisor to see and approve assigned-shop requests, and blocks unassigned-shop requests', async () => {
    const adminCaller = appRouter.createCaller(makeCtx(adminId, 'admin'));
    await adminCaller.users.setStaffPin({
      id: supervisorId,
      pin: SUPERVISOR_PIN,
    });

    const db = getDatabase();
    const now = new Date();
    const nowIso = now.toISOString();
    const expiresAt = new Date(now.getTime() + 10 * 60_000).toISOString();
    const assignedReqId = `req-assigned-${nanoid(6)}`;
    const unassignedReqId = `req-unassigned-${nanoid(6)}`;

    db.insert(managerApprovalRequests)
      .values([
        {
          id: assignedReqId,
          tenantId,
          siteId,
          requesterId: cashierId,
          requesterRole: 'cashier',
          action: 'sale_price_override',
          resourceType: 'sale_checkout',
          resourceId: `res-${assignedReqId}`,
          reason: 'Assigned shop price edit',
          summary: { label: 'Assigned shop price edit' },
          status: 'pending',
          requiredApprovals: 1,
          approvalEvidence: [],
          requestedAt: nowIso,
          expiresAt,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
        {
          id: unassignedReqId,
          tenantId,
          siteId: otherSiteId,
          requesterId: cashierId,
          requesterRole: 'cashier',
          action: 'sale_price_override',
          resourceType: 'sale_checkout',
          resourceId: `res-${unassignedReqId}`,
          reason: 'Unassigned shop price edit',
          summary: { label: 'Unassigned shop price edit' },
          status: 'pending',
          requiredApprovals: 1,
          approvalEvidence: [],
          requestedAt: nowIso,
          expiresAt,
          createdAt: nowIso,
          updatedAt: nowIso,
        },
      ])
      .run();

    const supCaller = appRouter.createCaller(makeCtx(supervisorId, 'shop_supervisor', siteId));
    const queue = await supCaller.managerApprovals.queue({ limit: 50 });
    const queueIds = queue.items.map(item => item.id);
    expect(queueIds).toContain(assignedReqId);
    expect(queueIds).not.toContain(unassignedReqId);

    const approved = await supCaller.managerApprovals.decideWithPin({
      requestId: assignedReqId,
      approverId: supervisorId,
      pin: SUPERVISOR_PIN,
      decision: 'approved',
    });
    expect(approved.status).toBe('approved');

    await expect(
      supCaller.managerApprovals.decideWithPin({
        requestId: unassignedReqId,
        approverId: supervisorId,
        pin: SUPERVISOR_PIN,
        decision: 'approved',
      })
    ).rejects.toThrow();
  });
});
