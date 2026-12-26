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
