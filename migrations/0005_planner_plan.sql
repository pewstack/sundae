CREATE TABLE "planner_plan" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"service_type_id" text NOT NULL,
	"date" date NOT NULL,
	"timezone" text NOT NULL,
	"title" text NOT NULL,
	"theme" text NOT NULL,
	"series" text DEFAULT '' NOT NULL,
	"season" text DEFAULT '' NOT NULL,
	"speaker" text DEFAULT '' NOT NULL,
	"worship_leader" text DEFAULT '' NOT NULL,
	"scripture" text NOT NULL,
	"venue" text NOT NULL,
	"notes" text NOT NULL,
	"times" jsonb NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planner_plan_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD CONSTRAINT "planner_plan_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_plan_date_idx" ON "planner_plan" USING btree ("church_id","archived","date","id");