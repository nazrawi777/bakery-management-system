/**
 * Bakery Batch 2 schema extensions.
 *
 * All tables carry tenant_id and are purely additive so existing records
 * are preserved across migrations.
 *
 * @module db/schema/bakery
 */
import { check, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { nowIso, sqliteNow } from './base.js';
import { tenants, users } from './auth.js';
import { products } from './products.js';
import { providers } from './catalogs.js';

/**
 * Per-item and optional per-supplier package size & approved density config
 * (Feature 25). Changing a package size retires the previous configuration
 * and inserts a new version; conversion snapshots retain their exact package
 * row and values in `unit_conversion_snapshots`.
 */
export const itemUnitPackages = sqliteTable(
  'item_unit_packages',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    supplierId: text('supplier_id').references(() => providers.id),
    packageName: text('package_name').notNull().default('bag'),
    packageSize: real('package_size').notNull(),
    packageUnit: text('package_unit').notNull(),
    baseUnit: text('base_unit').notNull(),
    densityGramsPerMl: real('density_grams_per_ml'),
    densityApproved: integer('density_approved', { mode: 'boolean' }).notNull().default(false),
    densityApprovedBy: text('density_approved_by').references(() => users.id),
    densityApprovedAt: text('density_approved_at'),
    effectiveFrom: text('effective_from').notNull().default(sqliteNow).$defaultFn(nowIso),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdBy: text('created_by').references(() => users.id),
    createdAt: text('created_at').notNull().default(sqliteNow).$defaultFn(nowIso),
    updatedAt: text('updated_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [
    index('idx_item_unit_packages_tenant_product').on(table.tenantId, table.productId),
    index('idx_item_unit_packages_tenant_supplier').on(table.tenantId, table.supplierId),
    check('chk_item_unit_packages_size_pos', sql`${table.packageSize} > 0`),
    check(
      'chk_item_unit_packages_density_pos',
      sql`${table.densityGramsPerMl} IS NULL OR ${table.densityGramsPerMl} > 0`
    ),
  ]
);

/**
 * Immutable snapshot of the conversion factor/package size used on a
 * recorded transaction so later bag-size changes never rewrite history.
 */
export const unitConversionSnapshots = sqliteTable(
  'unit_conversion_snapshots',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    referenceType: text('reference_type').notNull(),
    referenceId: text('reference_id').notNull(),
    productId: text('product_id')
      .notNull()
      .references(() => products.id),
    supplierId: text('supplier_id').references(() => providers.id),
    packageId: text('package_id').references(() => itemUnitPackages.id),
    enteredQuantity: real('entered_quantity').notNull(),
    enteredUnit: text('entered_unit').notNull(),
    baseQuantity: real('base_quantity').notNull(),
    baseUnit: text('base_unit').notNull(),
    factorUsed: real('factor_used').notNull(),
    packageSizeUsed: real('package_size_used'),
    packageUnitUsed: text('package_unit_used'),
    densityGramsPerMlUsed: real('density_grams_per_ml_used'),
    createdBy: text('created_by').references(() => users.id),
    createdAt: text('created_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [
    index('idx_unit_conv_snapshots_tenant_ref').on(
      table.tenantId,
      table.referenceType,
      table.referenceId
    ),
    index('idx_unit_conv_snapshots_tenant_product').on(table.tenantId, table.productId),
  ]
);
