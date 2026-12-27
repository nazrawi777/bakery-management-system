ALTER TABLE `sites` ADD `site_type` text;--> statement-breakpoint
ALTER TABLE `sites` ADD `site_code` text;--> statement-breakpoint
CREATE UNIQUE INDEX `idx_sites_tenant_code` ON `sites` (`tenant_id`,`site_code`) WHERE "sites"."site_code" IS NOT NULL;