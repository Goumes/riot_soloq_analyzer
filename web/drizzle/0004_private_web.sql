CREATE TABLE `payload_parts` (
	`key` text NOT NULL,
	`part` integer NOT NULL,
	`bytes` blob NOT NULL,
	PRIMARY KEY(`key`, `part`)
);
--> statement-breakpoint
DROP INDEX `profiles_account_idx`;--> statement-breakpoint
ALTER TABLE `profiles` ADD `owner_id` text DEFAULT 'local' NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_owner_account_idx` ON `profiles` (`owner_id`,`puuid`,`platform`);--> statement-breakpoint
CREATE INDEX `profiles_owner_idx` ON `profiles` (`owner_id`,`created_at`,`id`);