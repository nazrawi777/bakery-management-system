CREATE TABLE IF NOT EXISTS `opening_balance_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`site_id` text NOT NULL REFERENCES `sites`(`id`),
	`business_date` text NOT NULL,
	`opening_cash_amount` real DEFAULT 0 NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL CHECK (`status` IN ('draft', 'approved')),
	`counted_by` text REFERENCES `users`(`id`),
	`approved_by` text REFERENCES `users`(`id`),
	`approved_at` text,
	`created_by` text NOT NULL REFERENCES `users`(`id`),
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `chk_opening_balance_cash_nonnegative` CHECK (`opening_cash_amount` >= 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_opening_balance_sessions_tenant_date` ON `opening_balance_sessions` (`tenant_id`, `business_date`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_opening_balance_sessions_site` ON `opening_balance_sessions` (`tenant_id`, `site_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_opening_balance_sessions_scope` ON `opening_balance_sessions` (`tenant_id`, `site_id`, `business_date`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `opening_balance_lines` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`session_id` text NOT NULL REFERENCES `opening_balance_sessions`(`id`),
	`product_id` text NOT NULL REFERENCES `products`(`id`),
	`supplier_id` text REFERENCES `providers`(`id`),
	`package_id` text REFERENCES `item_unit_packages`(`id`),
	`entered_quantity` real NOT NULL,
	`entered_unit` text NOT NULL,
	`base_quantity` real NOT NULL,
	`base_unit` text NOT NULL,
	`factor_used` real NOT NULL,
	`package_size_used` real,
	`package_unit_used` text,
	`density_grams_per_ml_used` real,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_opening_balance_lines_session` ON `opening_balance_lines` (`tenant_id`, `session_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_opening_balance_lines_product` ON `opening_balance_lines` (`tenant_id`, `product_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `opening_balance_corrections` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`session_id` text NOT NULL REFERENCES `opening_balance_sessions`(`id`),
	`product_id` text REFERENCES `products`(`id`),
	`correction_type` text NOT NULL CHECK (`correction_type` IN ('stock', 'cash')),
	`previous_amount` real NOT NULL,
	`corrected_amount` real NOT NULL,
	`reason` text NOT NULL,
	`corrected_by` text NOT NULL REFERENCES `users`(`id`),
	`corrected_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_opening_balance_corrections_session` ON `opening_balance_corrections` (`tenant_id`, `session_id`);
