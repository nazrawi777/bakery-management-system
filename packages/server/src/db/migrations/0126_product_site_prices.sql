ALTER TABLE products ADD COLUMN `product_kind` text CHECK (`product_kind` IN ('produced', 'resale'));
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `product_site_prices` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL REFERENCES `tenants`(`id`),
	`site_id` text NOT NULL REFERENCES `sites`(`id`),
	`product_id` text NOT NULL REFERENCES `products`(`id`),
	`price` real NOT NULL,
	`effective_from` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`created_by` text REFERENCES `users`(`id`),
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`updated_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	CONSTRAINT `chk_product_site_prices_price_nonnegative` CHECK(`price` >= 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX IF NOT EXISTS `idx_product_site_prices_scope` ON `product_site_prices` (`tenant_id`,`site_id`,`product_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `idx_product_site_prices_product` ON `product_site_prices` (`tenant_id`,`product_id`);
