import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { nanoid } from 'nanoid';
import { hash } from 'argon2';
import {
  UnitConversionError,
  convertBakeryQuantity,
  decimalDivide,
  decimalMultiply,
  normalizeBakeryUnit,
} from '@puntovivo/shared/units';
import { createServer, type PuntovivoServer } from '../index.js';
import {
  companies,
  itemUnitPackages,
  products,
  sites,
  tenants,
  unitConversionSnapshots,
  users,
} from '../db/schema.js';
import { appRouter } from '../trpc/router.js';
import type { Context } from '../trpc/context.js';

function makeContext(
  server: PuntovivoServer,
  opts: { tenantId: string; userId: string; role: string; siteId: string }
): Context {
  return {
    db: server.db,
    jwtSecret: 'test-secret',
    requestId: nanoid(),
    tenantId: opts.tenantId,
    siteId: opts.siteId,
    deviceId: 'test-device',
    user: {
      id: opts.userId,
      tenantId: opts.tenantId,
      email: `${opts.role}@test.local`,
      name: opts.role,
      role: opts.role,
    },
  } as unknown as Context;
}

describe('Feature 25: bakery unit conversion', () => {
  it('normalizes core bakery units and converts decimal-safely', () => {
    expect(normalizeBakeryUnit('bag')?.code).toBe('bag');
    expect(normalizeBakeryUnit('KG')?.code).toBe('kg');
    expect(normalizeBakeryUnit('g')?.code).toBe('g');
    expect(normalizeBakeryUnit('litre')?.code).toBe('litre');
    expect(normalizeBakeryUnit('ml')?.code).toBe('ml');
    expect(normalizeBakeryUnit('piece')?.code).toBe('piece');

    expect(
      convertBakeryQuantity(10, 'bag', null, { packageSize: 50, packageUnit: 'kg' })
    ).toMatchObject({ baseQuantity: 500000, baseUnit: 'g', packageSizeUsed: 50 });
    expect(convertBakeryQuantity(500, 'g', 'kg').baseQuantity).toBe(0.5);
    expect(convertBakeryQuantity(2.5, 'litre', 'ml').baseQuantity).toBe(2500);
    expect(decimalMultiply('0.1', '3')).toBe(0.3);
    expect(decimalDivide('1', '4')).toBe(0.25);
  });

  it('rejects kg-to-litre without an approved density', () => {
    expect(() => convertBakeryQuantity(1, 'kg', 'litre')).toThrow(UnitConversionError);
    expect(() =>
      convertBakeryQuantity(1, 'kg', 'litre', {
        densityGramsPerMl: 0.92,
        densityApproved: false,
      })
    ).toThrow(/approved density/i);
    expect(
      convertBakeryQuantity(0.92, 'kg', 'litre', {
        densityGramsPerMl: 0.92,
        densityApproved: true,
      }).baseQuantity
    ).toBe(1);
  });

  describe('tRPC procedures & immutable snapshots', () => {
    let server: PuntovivoServer;
    let tenantId: string;
    let siteId: string;
    let adminId: string;
    let managerId: string;
    let cashierId: string;
    let viewerId: string;
    let accountantId: string;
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
      adminId = nanoid();
      managerId = nanoid();
      cashierId = nanoid();
      viewerId = nanoid();
      accountantId = nanoid();
      productId = nanoid();
      const pw = await hash('TestPass123!');

      const companyId = nanoid();
      const tenantValues: typeof tenants.$inferInsert = {
        id: tenantId,
        name: 'Bakery Test',
        slug: `bakery-${nanoid(6)}`,
      };
      await server.db.insert(tenants).values(tenantValues).run();
      await server.db.insert(companies).values({
        id: companyId,
        tenantId,
        name: 'Bakery Co',
      }).run();
      const siteValues: typeof sites.$inferInsert = {
        id: siteId,
        tenantId,
        companyId,
        name: 'Main Bakery',
        siteCode: 'MAIN',
        siteType: 'factory',
      };
      await server.db.insert(sites).values(siteValues).run();
      for (const [id, role] of [
        [adminId, 'admin'],
        [managerId, 'manager'],
        [cashierId, 'cashier'],
        [viewerId, 'viewer'],
        [accountantId, 'accountant'],
      ] as const) {
        await server.db.insert(users).values({
          id,
          tenantId,
          email: `${role}-${nanoid(4)}@test.local`,
          name: role,
          passwordHash: pw,
          role,
          isActive: true,
        }).run();
      }
      await server.db.insert(products).values({
        id: productId,
        tenantId,
        name: 'Wheat Flour',
        sku: `FL-${nanoid(4)}`,
        costPrice: 50,
        salePrice: 100,
        isActive: true,
      } as never).run();
    });

    it('lets owner configure bag size, records immutable snapshot, and preserves history after resize', async () => {
      const owner = appRouter.createCaller(
        makeContext(server, { tenantId, userId: adminId, role: 'admin', siteId })
      );
      const cashier = appRouter.createCaller(
        makeContext(server, { tenantId, userId: cashierId, role: 'cashier', siteId })
      );

      await expect(
        cashier.units.savePackage({
          productId,
          packageName: 'bag',
          packageSize: 50,
          packageUnit: 'kg',
          baseUnit: 'g',
        })
      ).rejects.toThrow();

      const pkg = await owner.units.savePackage({
        productId,
        packageName: 'bag',
        packageSize: 50,
        packageUnit: 'kg',
        baseUnit: 'g',
      });

      const converted = await cashier.units.convert({
        quantity: 10,
        fromUnit: 'bag',
        productId,
      });
      expect(converted.baseQuantity).toBe(500000);
      expect(converted.baseUnit).toBe('g');

      await expect(
        owner.units.savePackage({
          productId,
          packageName: 'bottle',
          packageSize: 1,
          packageUnit: 'litre',
          baseUnit: 'g',
        })
      ).rejects.toThrow(/same measurement dimension/i);

      const snap = await cashier.units.recordConversionSnapshot({
        productId,
        referenceType: 'receipt',
        referenceId: 'rcpt-1',
        quantity: 4,
        fromUnit: 'bag',
      });
      expect(snap.baseQuantity).toBe(200000);
      expect(snap.packageSizeUsed).toBe(50);

      const resized = await owner.units.savePackage({
        id: pkg.id,
        productId,
        packageName: 'bag',
        packageSize: 25,
        packageUnit: 'kg',
        baseUnit: 'g',
      });
      expect(resized.id).not.toBe(pkg.id);
      expect(resized.packageSize).toBe(25);

      const packageHistory = await server.db
        .select()
        .from(itemUnitPackages)
        .where(eq(itemUnitPackages.productId, productId))
        .all();
      expect(packageHistory).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ id: pkg.id, packageSize: 50, isActive: false }),
          expect.objectContaining({ id: resized.id, packageSize: 25, isActive: true }),
        ])
      );

      const afterResize = await cashier.units.convert({
        quantity: 4,
        fromUnit: 'bag',
        productId,
      });
      expect(afterResize.baseQuantity).toBe(100000);

      const stored = await server.db
        .select()
        .from(unitConversionSnapshots)
        .where(eq(unitConversionSnapshots.id, snap.id))
        .get();
      expect(stored?.baseQuantity).toBe(200000);
      expect(stored?.packageSizeUsed).toBe(50);
    });

    it('blocks viewer and accountant from recording conversion snapshots', async () => {
      const viewer = appRouter.createCaller(
        makeContext(server, { tenantId, userId: viewerId, role: 'viewer', siteId })
      );
      const accountant = appRouter.createCaller(
        makeContext(server, { tenantId, userId: accountantId, role: 'accountant', siteId })
      );

      await expect(
        viewer.units.recordConversionSnapshot({
          productId,
          referenceType: 'test',
          referenceId: 'v1',
          quantity: 1,
          fromUnit: 'kg',
        })
      ).rejects.toThrow();

      await expect(
        accountant.units.recordConversionSnapshot({
          productId,
          referenceType: 'test',
          referenceId: 'a1',
          quantity: 1,
          fromUnit: 'kg',
        })
      ).rejects.toThrow();
    });

    it('reserves product price writes to the owner', async () => {
      const manager = appRouter.createCaller(
        makeContext(server, { tenantId, userId: managerId, role: 'manager', siteId })
      );
      const product = await server.db
        .select()
        .from(products)
        .where(eq(products.id, productId))
        .get();
      expect(product).toBeDefined();

      await expect(
        manager.products.create({ name: 'Manager attempt', sku: `MGR-${nanoid(4)}`, productKind: 'produced' })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
      await expect(
        manager.products.update({ id: productId, version: product!.version, price: 125 })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    });

    it('uses an owner-approved price for the selected site', async () => {
      const owner = appRouter.createCaller(
        makeContext(server, { tenantId, userId: adminId, role: 'admin', siteId })
      );
      const manager = appRouter.createCaller(
        makeContext(server, { tenantId, userId: managerId, role: 'manager', siteId })
      );
      await expect(
        manager.products.setSitePrice({ productId, siteId, price: 90 })
      ).rejects.toMatchObject({ code: 'FORBIDDEN' });

      await owner.products.setSitePrice({ productId, siteId, price: 90 });
      const sitePrices = await owner.products.sitePrices({ productId, siteId });
      expect(sitePrices.items).toEqual([expect.objectContaining({ productId, siteId, price: 90 })]);
      const catalog = await owner.products.list({ page: 1, perPage: 50, siteId });
      expect(catalog.items.find(item => item.id === productId)?.price).toBe(90);
    });
  });
});
