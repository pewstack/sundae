ALTER TABLE "planner_position" ADD COLUMN "declined_users" jsonb;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "automatic" jsonb;--> statement-breakpoint
UPDATE "planner_position" SET "declined_users" = jsonb_build_array("user_id")
WHERE "status" = 'declined' AND "user_id" IS NOT NULL;
