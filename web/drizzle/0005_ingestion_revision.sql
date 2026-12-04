ALTER TABLE `profiles` ADD `ingestion_revision` integer DEFAULT 0 NOT NULL;
--> statement-breakpoint
-- These metadata values are read while preparing a refresh or merging a backup.
CREATE TRIGGER `ingestion_meta_insert` AFTER INSERT ON `app_meta`
WHEN NEW.key IN ('player', 'context', 'static_data') OR NEW.key GLOB 'workspace:*'
BEGIN
  UPDATE profiles SET ingestion_revision=ingestion_revision+1 WHERE id=NEW.profile_id;
END;
--> statement-breakpoint
CREATE TRIGGER `ingestion_meta_update` AFTER UPDATE OF value ON `app_meta`
WHEN OLD.value IS NOT NEW.value
  AND (NEW.key IN ('player', 'context', 'static_data') OR NEW.key GLOB 'workspace:*')
BEGIN
  UPDATE profiles SET ingestion_revision=ingestion_revision+1 WHERE id=NEW.profile_id;
END;
