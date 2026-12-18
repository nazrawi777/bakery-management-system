CREATE TABLE `user_site_assignments` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`user_id` text NOT NULL,
	`site_id` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`granted_by` text,
	`granted_at` text DEFAULT (datetime('now')) NOT NULL,
	`expires_at` text,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`granted_by`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idx_user_site_assignments_unique` ON `user_site_assignments` (`tenant_id`,`user_id`,`site_id`);--> statement-breakpoint
CREATE INDEX `idx_user_site_assignments_tenant_user` ON `user_site_assignments` (`tenant_id`,`user_id`);--> statement-breakpoint
CREATE INDEX `idx_user_site_assignments_site` ON `user_site_assignments` (`site_id`);--> statement-breakpoint
INSERT OR IGNORE INTO `user_site_assignments` (`id`, `tenant_id`, `user_id`, `site_id`, `is_active`, `granted_at`)
SELECT
  lower(hex(randomblob(16))),
  u.`tenant_id`,
  u.`id`,
  s.`id`,
  1,
  datetime('now')
FROM `users` u
INNER JOIN `sites` s
  ON s.`tenant_id` = u.`tenant_id`
WHERE u.`role` != 'admin'
  AND (s.`is_active` = 1 OR s.`is_active` IS NULL);
