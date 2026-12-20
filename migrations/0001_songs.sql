CREATE TABLE "song" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"writer" text NOT NULL,
	"artist" text NOT NULL,
	"language" text NOT NULL,
	"credits" text NOT NULL,
	"source" text NOT NULL,
	"archived" boolean DEFAULT false NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	CONSTRAINT "song_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "song_arrangement" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"song_id" text NOT NULL,
	"name" text NOT NULL,
	"revision" integer NOT NULL,
	CONSTRAINT "song_arrangement_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "song_draft" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"author_id" text NOT NULL,
	"fields" jsonb NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "song_draft_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
CREATE TABLE "song_preferences" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"preferences" jsonb NOT NULL,
	CONSTRAINT "song_preferences_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "song_revision" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"arrangement_id" text NOT NULL,
	"revision" integer NOT NULL,
	"fields" jsonb NOT NULL,
	"author_id" text,
	"published_by" text NOT NULL,
	"published_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "song_revision_church_id_id_pk" PRIMARY KEY("church_id","id"),
	CONSTRAINT "song_revision_number_key" UNIQUE("church_id","arrangement_id","revision")
);
--> statement-breakpoint
CREATE TABLE "song_set_entry" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"set_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"key" text NOT NULL,
	"position" integer NOT NULL,
	CONSTRAINT "song_set_entry_church_id_id_pk" PRIMARY KEY("church_id","id"),
	CONSTRAINT "song_set_entry_position_key" UNIQUE("church_id","set_id","position")
);
--> statement-breakpoint
CREATE TABLE "song_setlist" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"title" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "song_setlist_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "song" ADD CONSTRAINT "song_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_arrangement" ADD CONSTRAINT "song_arrangement_song_fk" FOREIGN KEY ("church_id","song_id") REFERENCES "public"."song"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_draft" ADD CONSTRAINT "song_draft_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_draft" ADD CONSTRAINT "song_draft_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_preferences" ADD CONSTRAINT "song_preferences_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_preferences" ADD CONSTRAINT "song_preferences_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_revision" ADD CONSTRAINT "song_revision_author_id_user_id_fk" FOREIGN KEY ("author_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_revision" ADD CONSTRAINT "song_revision_arrangement_fk" FOREIGN KEY ("church_id","arrangement_id") REFERENCES "public"."song_arrangement"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_set_entry" ADD CONSTRAINT "song_set_entry_set_fk" FOREIGN KEY ("church_id","set_id") REFERENCES "public"."song_setlist"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_set_entry" ADD CONSTRAINT "song_set_entry_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_setlist" ADD CONSTRAINT "song_setlist_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "song_arrangement_name_idx" ON "song_arrangement" USING btree ("church_id","song_id",lower("name"));--> statement-breakpoint
CREATE INDEX "song_draft_author_idx" ON "song_draft" USING btree ("church_id","author_id");