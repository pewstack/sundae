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
ALTER TABLE "planner_service_type" ADD CONSTRAINT "planner_service_type_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planner_service_type_name_idx" ON "planner_service_type" USING btree ("church_id",lower("name"));