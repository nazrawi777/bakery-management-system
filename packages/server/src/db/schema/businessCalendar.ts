import { index, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { nowIso, sqliteNow } from './base.js';
import { tenants, users } from './auth.js';

/** Owner-maintained holiday and season notes; these do not affect accounting or date math. */
export const businessCalendarNotes = sqliteTable(
  'business_calendar_notes',
  {
    id: text('id').primaryKey(),
    tenantId: text('tenant_id')
      .notNull()
      .references(() => tenants.id),
    kind: text('kind', { enum: ['holiday', 'season'] }).notNull(),
    title: text('title').notNull(),
    note: text('note').notNull().default(''),
    createdBy: text('created_by')
      .notNull()
      .references(() => users.id),
    createdAt: text('created_at').notNull().default(sqliteNow).$defaultFn(nowIso),
    updatedAt: text('updated_at').notNull().default(sqliteNow).$defaultFn(nowIso),
  },
  table => [index('idx_business_calendar_notes_tenant_kind').on(table.tenantId, table.kind)]
);
