CREATE TABLE "planner_live" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"service_id" text NOT NULL,
	"start" bigint NOT NULL,
	"revision" text NOT NULL,
	"run" jsonb NOT NULL,
	CONSTRAINT "planner_live_church_id_plan_id_service_id_start_pk" PRIMARY KEY("church_id","plan_id","service_id","start")
);
--> statement-breakpoint
ALTER TABLE "planner_live" ADD CONSTRAINT "planner_live_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;
