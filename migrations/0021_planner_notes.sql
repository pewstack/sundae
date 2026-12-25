CREATE TABLE "planner_settings" (
  "church_id" text PRIMARY KEY NOT NULL,
  "version" integer NOT NULL,
  "categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
  "restrictions" jsonb DEFAULT '[]'::jsonb NOT NULL,
  CONSTRAINT "planner_settings_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade
);
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "extra_notes" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "extra_notes" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
-- Preserve the audience of frozen Live orders across later service type changes.
UPDATE "planner_live" AS l
SET "run" = jsonb_set(l."run", '{serviceTypeId}', to_jsonb(p."service_type_id"))
FROM "planner_publication" AS p
WHERE p."church_id" = l."church_id" AND p."id" = l."plan_id";
