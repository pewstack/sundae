CREATE TABLE "planner_publication" (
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
	"service_order" jsonb DEFAULT '{"targetMinutes":null,"items":[]}'::jsonb NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"service_name" text NOT NULL,
	"author_id" text NOT NULL,
	"author" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"changes" jsonb NOT NULL,
	CONSTRAINT "planner_publication_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD CONSTRAINT "planner_publication_plan_fk" FOREIGN KEY ("church_id","id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_publication_date_idx" ON "planner_publication" USING btree ("church_id","archived","date","id");