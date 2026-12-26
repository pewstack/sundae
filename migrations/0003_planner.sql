CREATE TABLE "church_team" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "church_team_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "church_team_member" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"organization_member_id" text NOT NULL,
	"church_member_id" text,
	"active" boolean NOT NULL,
	"leader" boolean NOT NULL,
	CONSTRAINT "church_team_member_church_id_team_id_user_id_pk" PRIMARY KEY("church_id","team_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "planner_asset" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"latest" integer NOT NULL,
	CONSTRAINT "planner_asset_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_availability" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"version" text NOT NULL,
	"settings" jsonb NOT NULL,
	CONSTRAINT "planner_availability_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "planner_calendar" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"locale" text NOT NULL,
	"digest" text NOT NULL,
	CONSTRAINT "planner_calendar_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "planner_communication_rule" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"version" integer NOT NULL,
	"settings" jsonb NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"decline_policy" jsonb,
	CONSTRAINT "planner_communication_rule_church_id_team_id_pk" PRIMARY KEY("church_id","team_id")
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
	"retried_at" timestamp with time zone,
	"retry_at" timestamp with time zone,
	"payload_digest" text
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
CREATE TABLE "planner_file" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"asset_id" text NOT NULL,
	"revision" integer NOT NULL,
	"filename" text NOT NULL,
	"content_type" text NOT NULL,
	"size" integer NOT NULL,
	"deleting" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planner_file_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_household" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"owner" text NOT NULL,
	"membership" text NOT NULL,
	"partner" text,
	"partner_membership" text,
	"mode" text NOT NULL,
	"confirmed" boolean DEFAULT false NOT NULL,
	"expires" timestamp with time zone NOT NULL
);
--> statement-breakpoint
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
CREATE TABLE "planner_music_appearance" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"service_id" text NOT NULL,
	"performed" boolean NOT NULL,
	"ordinal" integer NOT NULL,
	"song_id" text NOT NULL,
	"arrangement_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"date" date NOT NULL,
	"instant" timestamp with time zone NOT NULL,
	"clock" text NOT NULL,
	CONSTRAINT "planner_music_appearance_pk" PRIMARY KEY("church_id","plan_id","service_id","performed","ordinal")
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
CREATE TABLE "planner_plan" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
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
	"team_calls" jsonb DEFAULT '{}'::jsonb NOT NULL,
	"cancellation_version" integer,
	"calendar_version" integer,
	"calendar_updated_at" timestamp with time zone,
	"extra_notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "planner_plan_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_position" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"service_id" text,
	"service_ids" jsonb,
	"calls" jsonb,
	"attendance" jsonb,
	"user_id" text,
	"membership" text,
	"request_id" text,
	"status" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"group_label" text,
	"team_id" text,
	"team_position_id" text,
	"seat" integer,
	"signup_id" text,
	"decline_reason" text,
	"declined_users" jsonb,
	"automatic" jsonb,
	"substitute" jsonb,
	CONSTRAINT "planner_position_church_id_id_pk" PRIMARY KEY("church_id","id"),
	CONSTRAINT "planner_position_team_link" CHECK (num_nonnulls("planner_position"."team_id", "planner_position"."team_position_id", "planner_position"."seat") = 0 or
      (num_nonnulls("planner_position"."team_id", "planner_position"."team_position_id", "planner_position"."seat") = 3 and "planner_position"."seat" between 1 and 100))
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
CREATE TABLE "planner_preset" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"name" text NOT NULL,
	"definition" jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "planner_publication" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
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
	"extra_notes" jsonb DEFAULT '[]'::jsonb NOT NULL,
	CONSTRAINT "planner_publication_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_qualification" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"position_id" text NOT NULL,
	CONSTRAINT "planner_qualification_church_id_team_id_user_id_position_id_pk" PRIMARY KEY("church_id","team_id","user_id","position_id")
);
--> statement-breakpoint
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
CREATE TABLE "planner_service_team" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"service_type_id" text NOT NULL,
	CONSTRAINT "planner_service_team_church_id_team_id_service_type_id_pk" PRIMARY KEY("church_id","team_id","service_type_id")
);
--> statement-breakpoint
CREATE TABLE "planner_service_type" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"name" text NOT NULL,
	"venue" text NOT NULL,
	"timezone" text NOT NULL,
	"time" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "planner_service_type_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "planner_settings" (
	"church_id" text PRIMARY KEY NOT NULL,
	"version" integer NOT NULL,
	"categories" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"restrictions" jsonb DEFAULT '[]'::jsonb NOT NULL
);
--> statement-breakpoint
CREATE TABLE "planner_team_position" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"needed" integer NOT NULL,
	CONSTRAINT "planner_team_position_church_id_team_id_id_pk" PRIMARY KEY("church_id","team_id","id"),
	CONSTRAINT "planner_team_position_needed" CHECK ("planner_team_position"."needed" between 1 and 100)
);
--> statement-breakpoint
CREATE TABLE "planner_template" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"media" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"name" text NOT NULL,
	"service_type_id" text NOT NULL,
	"timezone" text NOT NULL,
	"venue" text NOT NULL,
	"team_calls" jsonb DEFAULT '{}'::jsonb NOT NULL,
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
ALTER TABLE "church_team" ADD CONSTRAINT "church_team_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_organization_member_id_organization_member_id_fk" FOREIGN KEY ("organization_member_id") REFERENCES "public"."organization_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_church_member_id_church_member_id_fk" FOREIGN KEY ("church_member_id") REFERENCES "public"."church_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_asset" ADD CONSTRAINT "planner_asset_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_availability" ADD CONSTRAINT "planner_availability_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_availability" ADD CONSTRAINT "planner_availability_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_communication_rule" ADD CONSTRAINT "planner_communication_rule_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_completion" ADD CONSTRAINT "planner_completion_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_delivery" ADD CONSTRAINT "planner_delivery_position_fk" FOREIGN KEY ("church_id","position_id") REFERENCES "public"."planner_position"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_device" ADD CONSTRAINT "planner_device_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_device" ADD CONSTRAINT "planner_device_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_file" ADD CONSTRAINT "planner_file_asset_fk" FOREIGN KEY ("church_id","asset_id") REFERENCES "public"."planner_asset"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_partner_user_id_fk" FOREIGN KEY ("partner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_live" ADD CONSTRAINT "planner_live_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_music_appearance" ADD CONSTRAINT "planner_music_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_music_appearance" ADD CONSTRAINT "planner_music_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_notice" ADD CONSTRAINT "planner_notice_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_notice" ADD CONSTRAINT "planner_notice_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_outbox" ADD CONSTRAINT "planner_outbox_notice_id_planner_notice_id_fk" FOREIGN KEY ("notice_id") REFERENCES "public"."planner_notice"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_plan" ADD CONSTRAINT "planner_plan_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_plan_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_team_fk" FOREIGN KEY ("church_id","team_id","team_position_id") REFERENCES "public"."planner_team_position"("church_id","team_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preference" ADD CONSTRAINT "planner_preference_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preference" ADD CONSTRAINT "planner_preference_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preset" ADD CONSTRAINT "planner_preset_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_preset" ADD CONSTRAINT "planner_preset_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_publication" ADD CONSTRAINT "planner_publication_plan_fk" FOREIGN KEY ("church_id","id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_qualification" ADD CONSTRAINT "planner_qualification_member_fk" FOREIGN KEY ("church_id","team_id","user_id") REFERENCES "public"."church_team_member"("church_id","team_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_qualification" ADD CONSTRAINT "planner_qualification_position_fk" FOREIGN KEY ("church_id","team_id","position_id") REFERENCES "public"."planner_team_position"("church_id","team_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_reschedule" ADD CONSTRAINT "planner_reschedule_plan_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_team" ADD CONSTRAINT "planner_service_team_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_team" ADD CONSTRAINT "planner_service_team_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_type" ADD CONSTRAINT "planner_service_type_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_settings" ADD CONSTRAINT "planner_settings_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_team_position" ADD CONSTRAINT "planner_team_position_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_template" ADD CONSTRAINT "planner_template_service_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "church_team_name_idx" ON "church_team" USING btree ("church_id",lower("name"));--> statement-breakpoint
CREATE INDEX "church_team_member_user_idx" ON "church_team_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "church_team_member_org_idx" ON "church_team_member" USING btree ("organization_member_id");--> statement-breakpoint
CREATE INDEX "church_team_member_church_idx" ON "church_team_member" USING btree ("church_member_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_calendar_digest_idx" ON "planner_calendar" USING btree ("digest");--> statement-breakpoint
CREATE INDEX "planner_delivery_request_idx" ON "planner_delivery" USING btree ("church_id","request_id","created_at");--> statement-breakpoint
CREATE INDEX "planner_delivery_position_idx" ON "planner_delivery" USING btree ("church_id","position_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_device_endpoint_idx" ON "planner_device" USING btree ("church_id","endpoint");--> statement-breakpoint
CREATE INDEX "planner_device_account_idx" ON "planner_device" USING btree ("church_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_file_version_idx" ON "planner_file" USING btree ("church_id","asset_id","revision");--> statement-breakpoint
CREATE INDEX "planner_household_owner_idx" ON "planner_household" USING btree ("church_id","owner");--> statement-breakpoint
CREATE INDEX "planner_household_partner_idx" ON "planner_household" USING btree ("church_id","partner");--> statement-breakpoint
CREATE INDEX "planner_music_song_idx" ON "planner_music_appearance" USING btree ("church_id","song_id","performed","instant","plan_id","ordinal","service_id");--> statement-breakpoint
CREATE INDEX "planner_music_arrangement_idx" ON "planner_music_appearance" USING btree ("church_id","song_id","arrangement_id","performed","instant","plan_id","ordinal","service_id");--> statement-breakpoint
CREATE INDEX "planner_music_revision_idx" ON "planner_music_appearance" USING btree ("church_id","revision_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_notice_event_idx" ON "planner_notice" USING btree ("church_id","user_id","event");--> statement-breakpoint
CREATE INDEX "planner_notice_inbox_idx" ON "planner_notice" USING btree ("church_id","user_id","created_at");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_outbox_channel_idx" ON "planner_outbox" USING btree ("notice_id","channel");--> statement-breakpoint
CREATE INDEX "planner_outbox_due_idx" ON "planner_outbox" USING btree ("available_at");--> statement-breakpoint
CREATE INDEX "planner_plan_date_idx" ON "planner_plan" USING btree ("church_id","archived","date","id");--> statement-breakpoint
CREATE INDEX "planner_position_team_idx" ON "planner_position" USING btree ("church_id","team_id","team_position_id");--> statement-breakpoint
CREATE INDEX "planner_position_plan_idx" ON "planner_position" USING btree ("church_id","plan_id");--> statement-breakpoint
CREATE INDEX "planner_position_user_idx" ON "planner_position" USING btree ("church_id","user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_preset_name_idx" ON "planner_preset" USING btree ("church_id","user_id","membership","name");--> statement-breakpoint
CREATE INDEX "planner_publication_date_idx" ON "planner_publication" USING btree ("church_id","archived","date","id");--> statement-breakpoint
CREATE INDEX "planner_qualification_position_idx" ON "planner_qualification" USING btree ("church_id","team_id","position_id");--> statement-breakpoint
CREATE INDEX "planner_service_team_type_idx" ON "planner_service_team" USING btree ("church_id","service_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_service_type_name_idx" ON "planner_service_type" USING btree ("church_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "planner_team_position_name_idx" ON "planner_team_position" USING btree ("church_id","team_id",lower("name"));--> statement-breakpoint
CREATE UNIQUE INDEX "planner_template_name_idx" ON "planner_template" USING btree ("church_id",lower("name"));--> statement-breakpoint
-- A publication can change every service. A completion affects only its own service.
CREATE FUNCTION planner_index_music(target_church text, target_plan text, target_service text DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
  DELETE FROM planner_music_appearance
  WHERE church_id = target_church AND plan_id = target_plan
    AND (target_service IS NULL OR service_id = target_service);

  INSERT INTO planner_music_appearance
    (church_id, plan_id, service_id, performed, ordinal, song_id, arrangement_id, revision_id, date, instant, clock)
  SELECT p.church_id, p.id, slot->>'id', entry.performed, entry.ordinal - 1,
    a.song_id, a.id, r.id, p.date + coalesce((slot->>'dayOffset')::int, 0),
    (p.date + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE p.timezone, slot->>'time'
  FROM planner_publication p
  CROSS JOIN LATERAL jsonb_array_elements(p.times) slot
  LEFT JOIN planner_completion c ON c.church_id = p.church_id AND c.plan_id = p.id AND c.service_id = slot->>'id'
  CROSS JOIN LATERAL (
    SELECT false AS performed, ordinal, item
    FROM jsonb_array_elements(p.service_order->'items') WITH ORDINALITY AS planned(item, ordinal)
    WHERE item->>'serviceIds' IS NULL OR item->'serviceIds' ? (slot->>'id')
    UNION ALL
    SELECT true, ordinal, item
    FROM jsonb_array_elements(c.songs) WITH ORDINALITY AS actual(item, ordinal)
    WHERE item->>'skipped' = 'false'
  ) entry
  JOIN song_revision r ON r.church_id = p.church_id AND r.id = entry.item->>'revisionId'
  JOIN song_arrangement a ON a.church_id = r.church_id AND a.id = r.arrangement_id
  WHERE p.church_id = target_church AND p.id = target_plan AND slot->>'kind' = 'service'
    AND (target_service IS NULL OR slot->>'id' = target_service)
    AND NOT p.cancelled AND (NOT p.archived OR c.token IS NOT NULL);
$$;--> statement-breakpoint
CREATE FUNCTION planner_refresh_music() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'planner_publication' THEN
    PERFORM planner_index_music(NEW.church_id, NEW.id);
    RETURN NULL;
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND
      (OLD.church_id, OLD.plan_id, OLD.service_id) IS DISTINCT FROM
      (NEW.church_id, NEW.plan_id, NEW.service_id)) THEN
    PERFORM planner_index_music(OLD.church_id, OLD.plan_id, OLD.service_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM planner_index_music(NEW.church_id, NEW.plan_id, NEW.service_id);
  END IF;
  RETURN NULL;
END;
$$;--> statement-breakpoint
CREATE TRIGGER planner_publication_music AFTER INSERT OR UPDATE ON planner_publication
  FOR EACH ROW EXECUTE FUNCTION planner_refresh_music();--> statement-breakpoint
CREATE TRIGGER planner_completion_music AFTER INSERT OR UPDATE OR DELETE ON planner_completion
  FOR EACH ROW EXECUTE FUNCTION planner_refresh_music();
