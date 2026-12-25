ALTER TABLE "planner_position" ADD COLUMN "signup_id" text;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "decline_reason" text;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "substitute" jsonb;--> statement-breakpoint
ALTER TABLE "planner_communication_rule" ADD COLUMN "decline_policy" jsonb;
