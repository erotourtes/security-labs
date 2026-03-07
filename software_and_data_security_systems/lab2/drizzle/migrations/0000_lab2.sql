CREATE TABLE `user_auth` (
	`user_id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`otp` text,
	`otp_expires_at` text,
	`phone_number` text NOT NULL,
	`created_at` text DEFAULT (CURRENT_TIMESTAMP) NOT NULL,
	`password` text,
	`two_factor_enabled` integer DEFAULT 0 NOT NULL,
	`two_factor_secret` text,
	`pin` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_auth_phone_number_unique` ON `user_auth` (`phone_number`);--> statement-breakpoint
CREATE TABLE `users` (
	`id` integer PRIMARY KEY NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `user_auth`(`user_id`) ON UPDATE no action ON DELETE no action
);
