CREATE TABLE "planner_completion" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"service_id" text NOT NULL,
	"token" text NOT NULL,
	"songs" jsonb NOT NULL,
	"author_id" text NOT NULL,
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "planner_completion_church_id_plan_id_service_id_pk" PRIMARY KEY("church_id","plan_id","service_id")
);
--> statement-breakpoint
ALTER TABLE "planner_completion" ADD CONSTRAINT "planner_completion_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;
