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
