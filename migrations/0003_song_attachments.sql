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
