-- Preserve every existing row and object key in the default training profile.
PRAGMA defer_foreign_keys = ON;
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`role` text DEFAULT 'BOTTOM' NOT NULL,
	`puuid` text,
	`platform` text,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_account_idx` ON `profiles` (`puuid`,`platform`);
--> statement-breakpoint
INSERT INTO profiles(id,label,role,puuid,platform,created_at)
SELECT 'default', COALESCE((SELECT json_extract(value,'$.riot_id') FROM app_meta WHERE key='player'),'Mi entrenamiento'),
  CASE WHEN (SELECT json_extract(value,'$.player_profile.main_role') FROM app_meta WHERE key='context') IN ('TOP','JUNGLE','MIDDLE','BOTTOM','UTILITY')
    THEN (SELECT json_extract(value,'$.player_profile.main_role') FROM app_meta WHERE key='context') ELSE 'BOTTOM' END,
  (SELECT json_extract(value,'$.puuid') FROM app_meta WHERE key='player'),
  (SELECT json_extract(value,'$.platform') FROM app_meta WHERE key='player'),
  strftime('%Y-%m-%dT%H:%M:%fZ','now');
--> statement-breakpoint
CREATE TABLE `__new_matches` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`payload_key` text NOT NULL,
	`summary` text NOT NULL,
	`start_time` integer NOT NULL,
	`champion` text NOT NULL,
	`role` text NOT NULL,
	`patch` text NOT NULL,
	`review_status` text DEFAULT 'pending' NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`)
);
--> statement-breakpoint
INSERT INTO `__new_matches` (`profile_id`,`id`,`payload_key`,`summary`,`start_time`,`champion`,`role`,`patch`,`review_status`,`updated_at`) SELECT 'default',`id`,`payload_key`,`summary`,`start_time`,`champion`,`role`,`patch`,`review_status`,`updated_at` FROM `matches`;
--> statement-breakpoint
CREATE TABLE `__new_chat_threads` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL,
	`active_run_id` text,
	`lease_until` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`)
);
--> statement-breakpoint
INSERT INTO `__new_chat_threads` (`profile_id`,`id`,`payload`,`active_run_id`,`lease_until`,`created_at`,`updated_at`) SELECT 'default',`id`,`payload`,`active_run_id`,`lease_until`,`created_at`,`updated_at` FROM `chat_threads`;
--> statement-breakpoint
CREATE TABLE `__new_app_meta` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`key` text NOT NULL,
	`value` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `key`)
);
--> statement-breakpoint
INSERT INTO `__new_app_meta` (`profile_id`,`key`,`value`,`updated_at`) SELECT CASE WHEN key IN ('riot_key','riot_not_before','static_data') THEN 'global' ELSE 'default' END,`key`,`value`,`updated_at` FROM `app_meta`;
--> statement-breakpoint
CREATE TABLE `__new_refresh_jobs` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`status` text NOT NULL,
	`payload` text NOT NULL,
	`updated_at` text NOT NULL,
	`lease_until` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`profile_id`, `id`)
);
--> statement-breakpoint
INSERT INTO `__new_refresh_jobs` (`profile_id`,`id`,`status`,`payload`,`updated_at`,`lease_until`) SELECT 'default',`id`,`status`,`payload`,`updated_at`,`lease_until` FROM `refresh_jobs`;
--> statement-breakpoint
CREATE TABLE `__new_coach_sessions` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`)
);
--> statement-breakpoint
INSERT INTO `__new_coach_sessions` (`profile_id`,`id`,`payload`,`created_at`) SELECT 'default',`id`,`payload`,`created_at` FROM `coach_sessions`;
--> statement-breakpoint
CREATE TABLE `__new_annotations` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`match_id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`),
	FOREIGN KEY (`profile_id`,`match_id`) REFERENCES `__new_matches`(`profile_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_annotations` (`profile_id`,`id`,`match_id`,`payload`,`created_at`,`updated_at`) SELECT 'default',`id`,`match_id`,`payload`,`created_at`,`updated_at` FROM `annotations`;
--> statement-breakpoint
CREATE TABLE `__new_chat_messages` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`thread_id` text NOT NULL,
	`role` text NOT NULL,
	`request_id` text NOT NULL,
	`run_id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`),
	FOREIGN KEY (`profile_id`,`thread_id`) REFERENCES `__new_chat_threads`(`profile_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_chat_messages` (`profile_id`,`id`,`thread_id`,`role`,`request_id`,`run_id`,`payload`,`created_at`) SELECT 'default',`id`,`thread_id`,`role`,`request_id`,`run_id`,`payload`,`created_at` FROM `chat_messages`;
--> statement-breakpoint
CREATE TABLE `__new_chat_proposals` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`thread_id` text NOT NULL,
	`run_id` text NOT NULL,
	`payload` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`),
	FOREIGN KEY (`profile_id`,`thread_id`) REFERENCES `__new_chat_threads`(`profile_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_chat_proposals` (`profile_id`,`id`,`thread_id`,`run_id`,`payload`,`created_at`) SELECT 'default',`id`,`thread_id`,`run_id`,`payload`,`created_at` FROM `chat_proposals`;
--> statement-breakpoint
CREATE TABLE `__new_chat_snapshots` (
	`profile_id` text DEFAULT 'default' NOT NULL,
	`id` text NOT NULL,
	`thread_id` text NOT NULL,
	`run_id` text NOT NULL,
	`payload_key` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `id`),
	FOREIGN KEY (`profile_id`,`thread_id`) REFERENCES `__new_chat_threads`(`profile_id`,`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
INSERT INTO `__new_chat_snapshots` (`profile_id`,`id`,`thread_id`,`run_id`,`payload_key`,`created_at`) SELECT 'default',`id`,`thread_id`,`run_id`,`payload_key`,`created_at` FROM `chat_snapshots`;
--> statement-breakpoint
DROP TABLE `annotations`;
--> statement-breakpoint
DROP TABLE `chat_messages`;
--> statement-breakpoint
DROP TABLE `chat_proposals`;
--> statement-breakpoint
DROP TABLE `chat_snapshots`;
--> statement-breakpoint
DROP TABLE `matches`;
--> statement-breakpoint
DROP TABLE `chat_threads`;
--> statement-breakpoint
DROP TABLE `app_meta`;
--> statement-breakpoint
DROP TABLE `refresh_jobs`;
--> statement-breakpoint
DROP TABLE `coach_sessions`;
--> statement-breakpoint
ALTER TABLE `__new_matches` RENAME TO `matches`;
--> statement-breakpoint
ALTER TABLE `__new_chat_threads` RENAME TO `chat_threads`;
--> statement-breakpoint
ALTER TABLE `__new_app_meta` RENAME TO `app_meta`;
--> statement-breakpoint
ALTER TABLE `__new_refresh_jobs` RENAME TO `refresh_jobs`;
--> statement-breakpoint
ALTER TABLE `__new_coach_sessions` RENAME TO `coach_sessions`;
--> statement-breakpoint
ALTER TABLE `__new_annotations` RENAME TO `annotations`;
--> statement-breakpoint
ALTER TABLE `__new_chat_messages` RENAME TO `chat_messages`;
--> statement-breakpoint
ALTER TABLE `__new_chat_proposals` RENAME TO `chat_proposals`;
--> statement-breakpoint
ALTER TABLE `__new_chat_snapshots` RENAME TO `chat_snapshots`;
--> statement-breakpoint
CREATE INDEX `annotations_match_idx` ON `annotations` (`profile_id`,`match_id`);
--> statement-breakpoint
CREATE INDEX `chat_messages_thread_idx` ON `chat_messages` (`profile_id`,`thread_id`);
--> statement-breakpoint
CREATE UNIQUE INDEX `chat_messages_request_role_idx` ON `chat_messages` (`profile_id`,`thread_id`,`request_id`,`role`);
--> statement-breakpoint
CREATE INDEX `matches_start_idx` ON `matches` (`profile_id`,`start_time`);
