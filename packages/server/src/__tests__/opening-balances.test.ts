import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { hash } from 'argon2';
import { createServer, type PuntovivoServer } from '../index.js';
import {
  companies,
  inventoryBalances,
  inventoryMovements,
  openingBalanceCorrections,
  products,
  sites,
  tenants,
  unitConversionSnapshots,
  users,
  userSiteAssignments,
} from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import type { Context } from '../trpc/context.js';

function makeContext(
  server: PuntovivoServer,
  tenantId: string,
  userId: string,
  role: string,
  siteId: string
): Context {
  return {
    db: server.db,
    jwtSecret: 'test-secret',
    requestId: nanoid(),
    tenantId,
    siteId,
    deviceId: 'test-device',
    user: { id: userId, tenantId, email: `${role}@test.local`, name: role, role },
  } as unknown as Context;
}

describe('Feature 24 opening balances', () => {
  let server: PuntovivoServer;
  let tenantId: string;
  let siteId: string;
  let companyId: string;
  let ownerId: string;
  let factoryId: string;
  let productId: string;

  beforeAll(async () => {
    server = await createServer({ dbPath: ':memory:' });
  });
  afterAll(async () => {
    await server?.close();
  });

  beforeEach(async () => {
    tenantId = nanoid();
    siteId = nanoid();
    companyId = nanoid();
    ownerId = nanoid();
    factoryId = nanoid();
    productId = nanoid();
    const passwordHash = await hash('TestPass123!');
    const tenantValues: typeof tenants.$inferInsert = {
      id: tenantId,
      name: 'Bakery',
      slug: `bakery-${nanoid(6)}`,
    };
    await server.db.insert(tenants).values(tenantValues).run();
    await server.db.insert(companies).values({ id: companyId, tenantId, name: 'Bakery Co' }).run();
    await server.db
      .insert(sites)
      .values({
        id: siteId,
        tenantId,
        companyId,
        name: 'Main',
        siteCode: `M${nanoid(4)}`,
        siteType: 'factory',
        isActive: true,
      })
      .run();
    await server.db
      .insert(users)
      .values({
        id: ownerId,
        tenantId,
        email: `owner-${nanoid(4)}@test.local`,
        name: 'Owner',
        passwordHash,
        role: 'admin',
        isActive: true,
      })
      .run();
    await server.db
      .insert(users)
      .values({
        id: factoryId,
        tenantId,
        email: `factory-${nanoid(4)}@test.local`,
        name: 'Factory staff',
        passwordHash,
        role: 'factory_staff',
        isActive: true,
      })
      .run();
    await server.db
      .insert(userSiteAssignments)
      .values({
        id: nanoid(),
        tenantId,
        userId: factoryId,
        siteId,
        isActive: true,
        grantedBy: ownerId,
      })
      .run();
    await server.db
      .insert(products)
      .values({
        id: productId,
        tenantId,
        name: 'Flour',
        sku: `F${nanoid(5)}`,
        costPrice: 10,
        salePrice: 15,
        isActive: true,
      } as never)
      .run();
  });

  it('keeps a sale movement made after the saved count: count 100, sell 20, approve, stock 80', async () => {
    const owner = appRouter.createCaller(makeContext(server, tenantId, ownerId, 'admin', siteId));
    const factory = appRouter.createCaller(
      makeContext(server, tenantId, factoryId, 'factory_staff', siteId)
    );
    await server.db.insert(inventoryBalances).values({
      id: nanoid(), tenantId, siteId, productId, onHand: 100,
    }).run();
    const plan = await owner.inventory.openings.createPlan({ businessDate: '2026-12-28' });
    const session = plan.items.find(item => item.siteId === siteId)!;
    await factory.inventory.openings.saveDraft({
      sessionId: session.id,
      openingCashAmount: 0,
      lines: [{ productId, quantity: 100, unit: 'piece' }],
    });

    // Record the post-count sale movement and resulting live balance.
    await server.db.update(inventoryBalances).set({ onHand: 80 }).where(
      and(
        eq(inventoryBalances.tenantId, tenantId),
        eq(inventoryBalances.siteId, siteId),
        eq(inventoryBalances.productId, productId)
      )
    ).run();
    await server.db.insert(inventoryMovements).values({
      id: nanoid(), tenantId, siteId, productId, type: 'sale', quantity: -20,
      previousStock: 100, newStock: 80, reference: 'test-sale-after-count',
      notes: 'Sale after opening count was saved', createdBy: factoryId,
    }).run();

    await owner.inventory.openings.approve({ sessionId: session.id });
    expect(await server.db.select().from(inventoryBalances).where(
      and(
        eq(inventoryBalances.tenantId, tenantId),
        eq(inventoryBalances.siteId, siteId),
        eq(inventoryBalances.productId, productId)
      )
    ).get()).toMatchObject({ onHand: 80 });
  });

  it('converts bag counts to base stock on owner approval and requires reasoned corrections afterward', async () => {
    const owner = appRouter.createCaller(makeContext(server, tenantId, ownerId, 'admin', siteId));
    const factory = appRouter.createCaller(
      makeContext(server, tenantId, factoryId, 'factory_staff', siteId)
    );
    await owner.units.savePackage({
      productId,
      packageName: 'bag',
      packageSize: 50,
      packageUnit: 'kg',
      baseUnit: 'g',
    });
    const plan = await owner.inventory.openings.createPlan({ businessDate: '2026-12-28' });
    const session = plan.items.find(item => item.siteId === siteId)!;

    await server.db
      .insert(inventoryBalances)
      .values({ id: nanoid(), tenantId, siteId, productId, onHand: 3000 })
      .run();
    await factory.inventory.openings.saveDraft({
      sessionId: session.id,
      openingCashAmount: 1250,
      lines: [{ productId, quantity: 10, unit: 'bag' }],
    });
    expect(
      (await owner.inventory.openings.list({ businessDate: '2026-12-28' })).items[0]
    ).toMatchObject({
      status: 'draft',
      openingCashAmount: 1250,
      lines: [
        expect.objectContaining({
          enteredQuantity: 10,
          enteredUnit: 'bag',
          baseQuantity: 500000,
          baseUnit: 'g',
        }),
      ],
    });

    await owner.inventory.openings.approve({ sessionId: session.id });
    expect(
      await server.db
        .select()
        .from(inventoryBalances)
        .where(
          and(
            eq(inventoryBalances.tenantId, tenantId),
            eq(inventoryBalances.siteId, siteId),
            eq(inventoryBalances.productId, productId)
          )
        )
        .get()
    ).toMatchObject({ onHand: 500000 });
    const savedLine = (await owner.inventory.openings.list({ businessDate: '2026-12-28' }))
      .items[0]!.lines[0]!;
    expect(
      await server.db
        .select()
        .from(unitConversionSnapshots)
        .where(eq(unitConversionSnapshots.referenceId, savedLine.id))
        .get()
    ).toMatchObject({
      enteredQuantity: 10,
      enteredUnit: 'bag',
      baseQuantity: 500000,
      packageSizeUsed: 50,
    });
    await expect(owner.inventory.openings.approve({ sessionId: session.id })).rejects.toThrow(
      /already been approved/i
    );
    await expect(
      owner.inventory.openings.saveDraft({ sessionId: session.id, openingCashAmount: 0, lines: [] })
    ).rejects.toThrow(/correction with a reason/i);

    await owner.inventory.openings.correct({
      sessionId: session.id,
      correctionType: 'stock',
      productId,
      correctedAmount: 450000,
      reason: 'Recount found one bag short',
    });
    await owner.inventory.openings.correct({
      sessionId: session.id,
      correctionType: 'cash',
      correctedAmount: 1200,
      reason: 'Opening float recounted',
    });
    expect(
      await server.db
        .select()
        .from(inventoryBalances)
        .where(
          and(
            eq(inventoryBalances.tenantId, tenantId),
            eq(inventoryBalances.siteId, siteId),
            eq(inventoryBalances.productId, productId)
          )
        )
        .get()
    ).toMatchObject({ onHand: 450000 });
    expect(
      await server.db
        .select()
        .from(openingBalanceCorrections)
        .where(eq(openingBalanceCorrections.sessionId, session.id))
        .all()
    ).toHaveLength(2);
    expect(
      (await owner.inventory.openings.list({ businessDate: '2026-12-28' })).items[0]
    ).toMatchObject({ status: 'approved', openingCashAmount: 1200 });
  });
});
