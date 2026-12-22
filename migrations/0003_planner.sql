CREATE TABLE "planner_calendar" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"locale" text NOT NULL,
	"digest" text NOT NULL,
	CONSTRAINT "planner_calendar_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);
--> statement-breakpoint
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
CREATE TABLE "planner_delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"position_id" text NOT NULL,
	"request_id" text NOT NULL,
	"reminder" boolean NOT NULL,
	"locale" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"retried_at" timestamp with time zone
);
--> statement-breakpoint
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
	"service_order" jsonb DEFAULT '{"targetMinutes":null,"items":[]}'::jsonb NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planner_plan_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_position" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"service_id" text,
	"user_id" text,
	"membership" text,
	"request_id" text,
	"status" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planner_position_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_publication" (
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
	"service_order" jsonb DEFAULT '{"targetMinutes":null,"items":[]}'::jsonb NOT NULL,
	"cancelled" boolean DEFAULT false NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"leaders" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"service_name" text NOT NULL,
	"author_id" text NOT NULL,
	"author" text NOT NULL,
	"published_at" timestamp with time zone NOT NULL,
	"changes" jsonb NOT NULL,
	CONSTRAINT "planner_publication_church_id_id_pk" PRIMARY KEY("church_id","id")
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
CREATE TABLE "planner_template" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"service_type_id" text NOT NULL,
	"timezone" text NOT NULL,
	"venue" text NOT NULL,
	"positions" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"times" jsonb NOT NULL,
	"service_order" jsonb NOT NULL,
	CONSTRAINT "planner_template_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_unavailable" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "planner_unavailable_church_id_user_id_date_pk" PRIMARY KEY("church_id","user_id","date")
);
--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_completion" ADD CONSTRAINT "planner_completion_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_delivery" ADD CONSTRAINT "planner_delivery_position_fk" FOREIGN KEY ("church_id","position_id") REFERENCES "public"."planner_position"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_plan" ADD CONSTRAINT "planner_plan_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_plan_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_publication" ADD CONSTRAINT "planner_publication_plan_fk" FOREIGN KEY ("church_id","id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_type" ADD CONSTRAINT "planner_service_type_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_template" ADD CONSTRAINT "planner_template_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planner_calendar_digest_idx" ON "planner_calendar" USING btree ("digest");--> statement-breakpoint
CREATE INDEX "planner_delivery_request_idx" ON "planner_delivery" USING btree ("church_id","request_id","created_at");--> statement-breakpoint
CREATE INDEX "planner_plan_date_idx" ON "planner_plan" USING btree ("church_id","archived","date","id");--> statement-breakpoint
CREATE INDEX "planner_position_plan_idx" ON "planner_position" USING btree ("church_id","plan_id");--> statement-breakpoint
CREATE INDEX "planner_position_user_idx" ON "planner_position" USING btree ("church_id","user_id");--> statement-breakpoint
CREATE INDEX "planner_publication_date_idx" ON "planner_publication" USING btree ("church_id","archived","date","id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_service_type_name_idx" ON "planner_service_type" USING btree ("church_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "planner_template_name_idx" ON "planner_template" USING btree ("church_id",lower("name"));