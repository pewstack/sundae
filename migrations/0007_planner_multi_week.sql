CREATE TABLE "planner_calendar" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"locale" text NOT NULL,
	"digest" text NOT NULL,
	CONSTRAINT "planner_calendar_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
);

--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "series" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "season" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "speaker" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "worship_leader" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "series" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "season" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "speaker" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "worship_leader" text DEFAULT '' NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "planner_calendar" ADD CONSTRAINT "planner_calendar_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE UNIQUE INDEX "planner_calendar_digest_idx" ON "planner_calendar" USING btree ("digest");
