CREATE TABLE "planner_reschedule" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"version" integer NOT NULL,
	"actor_id" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"before" jsonb NOT NULL,
	"after" jsonb NOT NULL,
	"assignments" jsonb NOT NULL,
	CONSTRAINT "planner_reschedule_church_id_plan_id_version_pk" PRIMARY KEY("church_id","plan_id","version")
);
--> statement-breakpoint
ALTER TABLE "planner_reschedule" ADD CONSTRAINT "planner_reschedule_plan_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;
