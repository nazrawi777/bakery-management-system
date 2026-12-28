/**
 * Bakery Batch 2 schema extensions.
 *
 * All tables carry tenant_id and are purely additive so existing records
 * are preserved across migrations.
 *
 * @module db/schema/bakery
 */
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';
import { sql } from 'drizzle-orm';
import { nowIso, sqliteNow } from './base.js';
import { sites, tenants, users } from './auth.js';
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

/** Owner controlled opening baseline by location. Approved sessions are immutable except through correction records. */
export const openingBalanceSessions = sqliteTable(
  'opening_balance_sessions',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    siteId: text('site_id')
      .notNull()
      .references(() => sites.id),
    businessDate: text('business_date').notNull(),
    openingCashAmount: real('opening_cash_amount').notNull().default(0),
    status: text('status', { enum: ['draft', 'approved'] })
      .notNull()
      .default('draft'),
    countedBy: text('counted_by').references(() => users.id),
    approvedBy: text('approved_by').references(() => users.id),
    approvedAt: text('approved_at'),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull().default(sqliteNow).$defaultFn(nowIso),
    updatedAt: text('updated_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [
    index('idx_opening_balance_sessions_tenant_date').on(table.tenantId, table.businessDate),
    index('idx_opening_balance_sessions_site').on(table.tenantId, table.siteId),
    uniqueIndex('idx_opening_balance_sessions_scope').on(
      table.tenantId,
      table.siteId,
      table.businessDate
    ),
    check('chk_opening_balance_cash_nonnegative', sql`${table.openingCashAmount} >= 0`),
  ]
);

/** Counted stock line stores the frozen package conversion as base quantity. */
export const openingBalanceLines = sqliteTable(
  'opening_balance_lines',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    sessionId: text('session_id')
      .notNull()
      .references(() => openingBalanceSessions.id),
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
    /** Live stock when this saved physical count was recorded, used to preserve later movements. */
    stockAtCount: real('stock_at_count'),
    createdAt: text('created_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [
    index('idx_opening_balance_lines_session').on(table.tenantId, table.sessionId),
    index('idx_opening_balance_lines_product').on(table.tenantId, table.productId),
  ]
);

/** Append-only audit for owner corrections made after approval. */
export const openingBalanceCorrections = sqliteTable(
  'opening_balance_corrections',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    sessionId: text('session_id')
      .notNull()
      .references(() => openingBalanceSessions.id),
    productId: text('product_id').references(() => products.id),
    correctionType: text('correction_type', { enum: ['stock', 'cash'] }).notNull(),
    previousAmount: real('previous_amount').notNull(),
    correctedAmount: real('corrected_amount').notNull(),
    reason: text('reason').notNull(),
    correctedBy: text('corrected_by')
      .notNull()
      .references(() => users.id),
    correctedAt: text('corrected_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [index('idx_opening_balance_corrections_session').on(table.tenantId, table.sessionId)]
);
