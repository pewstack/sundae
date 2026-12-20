ALTER TABLE "user" ADD COLUMN "last_organization_id" text;--> statement-breakpoint
ALTER TABLE "user" ADD COLUMN "last_church_id" text;--> statement-breakpoint
-- Carry forward the most recently updated session with a selection. An
-- organization switch could leave the previous church on the old session.
UPDATE "user" AS u
SET "last_organization_id" = latest."active_organization_id",
    "last_church_id" = c."id"
FROM (
  SELECT DISTINCT ON ("user_id") "user_id", "active_organization_id", "active_church_id"
  FROM "session"
  WHERE "active_organization_id" IS NOT NULL
  ORDER BY "user_id", "updated_at" DESC, "id"
) AS latest
LEFT JOIN "church" AS c ON c."id" = latest."active_church_id"
  AND c."organization_id" = latest."active_organization_id"
WHERE u."id" = latest."user_id";--> statement-breakpoint
ALTER TABLE "session" DROP COLUMN "active_church_id";
