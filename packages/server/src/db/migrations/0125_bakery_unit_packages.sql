CREATE TABLE IF NOT EXISTS `item_unit_packages` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`product_id` text NOT NULL REFERENCES `products`(`id`),
	`supplier_id` text REFERENCES `providers`(`id`),
	`package_name` text DEFAULT 'bag' NOT NULL,
	`package_size` real NOT NULL,
	`package_unit` text NOT NULL,
	`base_unit` text NOT NULL,
	`density_grams_per_ml` real,
	`density_approved` integer DEFAULT 0 NOT NULL,
	`density_approved_by` text REFERENCES `users`(`id`),
	`density_approved_at` text,
	`effective_from` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`is_active` integer DEFAULT 1 NOT NULL,
	`created_by` text REFERENCES `users`(`id`),
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `chk_item_unit_packages_size_pos` CHECK(`package_size` > 0),
	CONSTRAINT `chk_item_unit_packages_density_pos` CHECK(`density_grams_per_ml` IS NULL OR `density_grams_per_ml` > 0)
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_item_unit_packages_tenant_product` ON `item_unit_packages` (`tenant_id`,`product_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_item_unit_packages_tenant_supplier` ON `item_unit_packages` (`tenant_id`,`supplier_id`);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `unit_conversion_snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`reference_type` text NOT NULL,
	`reference_id` text NOT NULL,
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
	`created_by` text REFERENCES `users`(`id`),
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL
);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_unit_conv_snapshots_tenant_ref` ON `unit_conversion_snapshots` (`tenant_id`,`reference_type`,`reference_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_unit_conv_snapshots_tenant_product` ON `unit_conversion_snapshots` (`tenant_id`,`product_id`);
