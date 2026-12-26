CREATE TABLE "song_attachment" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"revision_id" text NOT NULL,
	"name" text NOT NULL,
	"key" text,
	"source" jsonb NOT NULL,
	CONSTRAINT "song_attachment_church_id_id_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "song_attachment" ADD CONSTRAINT "song_attachment_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "song_attachment_revision_idx" ON "song_attachment" USING btree ("church_id","revision_id");
--> statement-breakpoint
CREATE TABLE "song_annotation" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"id" text NOT NULL,
	"attachment_id" text,
	"token" text NOT NULL,
	"mark" jsonb NOT NULL,
	CONSTRAINT "song_annotation_pk" PRIMARY KEY("church_id","user_id","revision_id","id")
);
--> statement-breakpoint
ALTER TABLE "song_annotation" ADD CONSTRAINT "song_annotation_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_annotation" ADD CONSTRAINT "song_annotation_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_annotation" ADD CONSTRAINT "song_annotation_attachment_fk" FOREIGN KEY ("church_id","attachment_id") REFERENCES "public"."song_attachment"("church_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "song_collection_entry" ADD COLUMN "sequence" jsonb;
--> statement-breakpoint
CREATE TABLE "song_session" (
	"church_id" text NOT NULL,
	"collection_id" text NOT NULL,
	"version" integer NOT NULL,
	"id" text NOT NULL,
	"leader_id" text NOT NULL,
	"serial" integer NOT NULL,
	"entry_id" text NOT NULL,
	"occurrence" integer,
	"expires_at" timestamp with time zone NOT NULL,
	CONSTRAINT "song_session_pk" PRIMARY KEY("church_id","collection_id")
);
--> statement-breakpoint
ALTER TABLE "song_session" ADD CONSTRAINT "song_session_leader_id_user_id_fk" FOREIGN KEY ("leader_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "song_session" ADD CONSTRAINT "song_session_collection_fk" FOREIGN KEY ("church_id","collection_id") REFERENCES "public"."song_collection"("church_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "song" ADD COLUMN "ccli" text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE "song_revision" ADD COLUMN "tags" text[] DEFAULT '{}' NOT NULL;--> statement-breakpoint
-- Match the existing ChordPro tags and keywords directives, including meta and CRLF charts.
UPDATE song_revision SET tags = ARRAY(
  SELECT DISTINCT btrim(label)
  FROM regexp_split_to_table(fields->>'chart', E'[\r\n]+') line
  CROSS JOIN LATERAL regexp_matches(line, '^\s*\{\s*(?:meta[:\s]+)?(?:tags|keywords)[:\s]+(.*)\}\s*$', 'i') directive
  CROSS JOIN LATERAL unnest(string_to_array(directive[1], ',')) label
  WHERE btrim(label) <> ''
) WHERE fields->>'chart' ~* '(tags|keywords)';--> statement-breakpoint
CREATE TABLE "song_usage" (
	"church_id" text NOT NULL,
	"id" text NOT NULL,
	"revision_id" text NOT NULL,
	"version" integer DEFAULT 1 NOT NULL,
	"date" date NOT NULL,
	"key" text NOT NULL,
	"printed" integer NOT NULL,
	"projected" integer NOT NULL,
	"recorded" integer NOT NULL,
	"translated" integer NOT NULL,
	"source" text NOT NULL,
	"credits" text NOT NULL,
	"ccli" text NOT NULL,
	CONSTRAINT "song_usage_pk" PRIMARY KEY("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "song_usage" ADD CONSTRAINT "song_usage_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "song_usage_date_idx" ON "song_usage" USING btree ("church_id","date");--> statement-breakpoint
CREATE INDEX "song_usage_revision_idx" ON "song_usage" USING btree ("church_id","revision_id");
