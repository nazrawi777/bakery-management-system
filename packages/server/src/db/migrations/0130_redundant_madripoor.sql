CREATE TABLE `day_close_session_reviews` (
	`id` text PRIMARY KEY NOT NULL,
	`tenant_id` text NOT NULL,
	`session_id` text NOT NULL,
	`review` text NOT NULL,
	`note` text NOT NULL,
	`reviewed_by_user_id` text NOT NULL,
	`reviewed_at` text NOT NULL,
	FOREIGN KEY (`tenant_id`) REFERENCES `tenants`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`session_id`) REFERENCES `cash_sessions`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`reviewed_by_user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_day_close_session_reviews_tenant_session` ON `day_close_session_reviews` (`tenant_id`,`session_id`);--> statement-breakpoint
CREATE INDEX `idx_day_close_session_reviews_tenant_date` ON `day_close_session_reviews` (`tenant_id`,`reviewed_at`);--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS day_close_session_reviews_no_update
BEFORE UPDATE ON day_close_session_reviews
BEGIN
  SELECT RAISE(ABORT, 'DAY_CLOSE_SESSION_REVIEW_IMMUTABLE');
END;
--> statement-breakpoint
CREATE TRIGGER IF NOT EXISTS day_close_session_reviews_no_delete
BEFORE DELETE ON day_close_session_reviews
BEGIN
  SELECT RAISE(ABORT, 'DAY_CLOSE_SESSION_REVIEW_IMMUTABLE');
END;
