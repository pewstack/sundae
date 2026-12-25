CREATE TABLE "planner_preset" (
  "id" text PRIMARY KEY NOT NULL,
  "church_id" text NOT NULL,
  "user_id" text NOT NULL,
  "membership" text NOT NULL,
  "name" text NOT NULL,
  "definition" jsonb NOT NULL,
  CONSTRAINT "planner_preset_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade,
  CONSTRAINT "planner_preset_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX "planner_preset_name_idx" ON "planner_preset" USING btree ("church_id","user_id","membership","name");
