CREATE TABLE "planner_availability" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"membership" text NOT NULL,
	"version" text NOT NULL,
	"settings" jsonb NOT NULL,
	CONSTRAINT "planner_availability_church_id_user_id_pk" PRIMARY KEY("church_id","user_id")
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
ALTER TABLE "planner_availability" ADD CONSTRAINT "planner_availability_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_availability" ADD CONSTRAINT "planner_availability_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_owner_user_id_fk" FOREIGN KEY ("owner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_household" ADD CONSTRAINT "planner_household_partner_user_id_fk" FOREIGN KEY ("partner") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_household_owner_idx" ON "planner_household" USING btree ("church_id","owner");--> statement-breakpoint
CREATE INDEX "planner_household_partner_idx" ON "planner_household" USING btree ("church_id","partner");
