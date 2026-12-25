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
CREATE TABLE "planner_qualification" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"user_id" text NOT NULL,
	"position_id" text NOT NULL,
	CONSTRAINT "planner_qualification_church_id_team_id_user_id_position_id_pk" PRIMARY KEY("church_id","team_id","user_id","position_id")
);
--> statement-breakpoint
CREATE TABLE "planner_service_team" (
	"church_id" text NOT NULL,
	"team_id" text NOT NULL,
	"service_type_id" text NOT NULL,
	CONSTRAINT "planner_service_team_church_id_team_id_service_type_id_pk" PRIMARY KEY("church_id","team_id","service_type_id")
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
ALTER TABLE "planner_position" ADD COLUMN "team_id" text;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "team_position_id" text;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "seat" integer;--> statement-breakpoint
ALTER TABLE "church_team" ADD CONSTRAINT "church_team_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_organization_member_id_organization_member_id_fk" FOREIGN KEY ("organization_member_id") REFERENCES "public"."organization_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_church_member_id_church_member_id_fk" FOREIGN KEY ("church_member_id") REFERENCES "public"."church_member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_team_member" ADD CONSTRAINT "church_team_member_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_qualification" ADD CONSTRAINT "planner_qualification_member_fk" FOREIGN KEY ("church_id","team_id","user_id") REFERENCES "public"."church_team_member"("church_id","team_id","user_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_qualification" ADD CONSTRAINT "planner_qualification_position_fk" FOREIGN KEY ("church_id","team_id","position_id") REFERENCES "public"."planner_team_position"("church_id","team_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_team" ADD CONSTRAINT "planner_service_team_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_service_team" ADD CONSTRAINT "planner_service_team_type_fk" FOREIGN KEY ("church_id","service_type_id") REFERENCES "public"."planner_service_type"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_team_position" ADD CONSTRAINT "planner_team_position_team_fk" FOREIGN KEY ("church_id","team_id") REFERENCES "public"."church_team"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "church_team_name_idx" ON "church_team" USING btree ("church_id",lower("name"));--> statement-breakpoint
CREATE INDEX "church_team_member_user_idx" ON "church_team_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "church_team_member_org_idx" ON "church_team_member" USING btree ("organization_member_id");--> statement-breakpoint
CREATE INDEX "church_team_member_church_idx" ON "church_team_member" USING btree ("church_member_id");--> statement-breakpoint
CREATE INDEX "planner_qualification_position_idx" ON "planner_qualification" USING btree ("church_id","team_id","position_id");--> statement-breakpoint
CREATE INDEX "planner_service_team_type_idx" ON "planner_service_team" USING btree ("church_id","service_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "planner_team_position_name_idx" ON "planner_team_position" USING btree ("church_id","team_id",lower("name"));--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_team_fk" FOREIGN KEY ("church_id","team_id","team_position_id") REFERENCES "public"."planner_team_position"("church_id","team_id","id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_position_team_idx" ON "planner_position" USING btree ("church_id","team_id","team_position_id");--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_team_link" CHECK (num_nonnulls("planner_position"."team_id", "planner_position"."team_position_id", "planner_position"."seat") = 0 or
      (num_nonnulls("planner_position"."team_id", "planner_position"."team_position_id", "planner_position"."seat") = 3 and "planner_position"."seat" between 1 and 100));
