CREATE TABLE "planner_communication_rule" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"version" integer NOT NULL,
	"settings" jsonb NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	CONSTRAINT "planner_communication_rule_church_id_team_id_pk" PRIMARY KEY("church_id","team_id")
);
--> statement-breakpoint
CREATE TABLE "planner_device" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"endpoint" text NOT NULL,
	"keys" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "planner_notice" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"event" text NOT NULL,
	"scope" jsonb NOT NULL,
	"content" jsonb NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "planner_outbox" (
	"id" text PRIMARY KEY NOT NULL,
	"notice_id" text NOT NULL,
	"channel" text NOT NULL,
	"attempts" integer DEFAULT 0 NOT NULL,
	"available_at" timestamp with time zone DEFAULT now(),
	"outcome" text DEFAULT 'queued' NOT NULL,
	"payload_digest" text
);
--> statement-breakpoint
CREATE TABLE "planner_preference" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"settings" jsonb NOT NULL,
	CONSTRAINT "planner_preference_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);
--> statement-breakpoint
ALTER TABLE "planner_communication_rule" ADD CONSTRAINT "planner_communication_rule_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_device" ADD CONSTRAINT "planner_device_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_device" ADD CONSTRAINT "planner_device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_notice" ADD CONSTRAINT "planner_notice_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_notice" ADD CONSTRAINT "planner_notice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_outbox" ADD CONSTRAINT "planner_outbox_notice_id_planner_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."planner_notice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preference" ADD CONSTRAINT "planner_preference_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preference" ADD CONSTRAINT "planner_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "planner_device_endpoint_idx" ON "planner_device" USING btree ("church_id","endpoint");--> statement-breakpoint
CREATE INDEX "planner_device_account_idx" ON "planner_device" USING btree ("church_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_notice_event_idx" ON "planner_notice" USING btree ("church_id","user_id","event");--> statement-breakpoint
CREATE INDEX "planner_notice_inbox_idx" ON "planner_notice" USING btree ("church_id","user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_outbox_channel_idx" ON "planner_outbox" USING btree ("notice_id","channel");--> statement-breakpoint
CREATE INDEX "planner_outbox_due_idx" ON "planner_outbox" USING btree ("available_at");