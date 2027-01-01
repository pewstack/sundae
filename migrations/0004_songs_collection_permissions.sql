ALTER TABLE "song_collection" ADD COLUMN "is_locked" boolean DEFAULT false NOT NULL;
--> statement-breakpoint
-- Preserve existing rehearsal links. Churches choose who can edit shared collections.
UPDATE "church_role"
SET "permission" = jsonb_set("permission"::jsonb, '{songs.collections}', '["read"]')::text
WHERE CASE WHEN "permission" IS JSON OBJECT THEN
  "permission"::jsonb @> '{"songs.library":["read"]}'
  AND NOT ("permission"::jsonb ? 'songs.collections')
END;
