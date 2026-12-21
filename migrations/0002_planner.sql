CREATE TABLE "planner_plan" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"service_type_id" text NOT NULL,
	"date" date NOT NULL,
	"timezone" text NOT NULL,
	"title" text NOT NULL,
	"theme" text NOT NULL,
	"scripture" text NOT NULL,
	"venue" text NOT NULL,
	"notes" text NOT NULL,
	"times" jsonb NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planner_plan_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_service_type" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"venue" text NOT NULL,
	"timezone" text NOT NULL,
	"time" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planner_service_type_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD CONSTRAINT "planner_plan_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_type" ADD CONSTRAINT "planner_service_type_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_plan_date_idx" ON "planner_plan" USING btree ("church_id","archived","date","id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_service_type_name_idx" ON "planner_service_type" USING btree ("church_id",lower("name"));