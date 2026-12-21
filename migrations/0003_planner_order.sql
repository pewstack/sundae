CREATE TABLE "planner_template" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"service_type_id" text NOT NULL,
	"timezone" text NOT NULL,
	"venue" text NOT NULL,
	"times" jsonb NOT NULL,
	"service_order" jsonb NOT NULL,
	CONSTRAINT "planner_template_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "service_order" jsonb DEFAULT '{"targetMinutes":null,"items":[]}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "planner_template" ADD CONSTRAINT "planner_template_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planner_template_name_idx" ON "planner_template" USING btree ("church_id",lower("name"));
