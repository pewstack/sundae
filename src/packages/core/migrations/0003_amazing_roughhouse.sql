CREATE TABLE "church_app" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"app_id" text NOT NULL,
	"enabled" boolean DEFAULT false NOT NULL,
	"settings" jsonb,
	"enabled_at" timestamp,
	"enabled_by" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "church_app_church_id_app_id_key" UNIQUE("church_id","app_id")
);
--> statement-breakpoint
CREATE TABLE "church_member" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "church_member_church_id_user_id_key" UNIQUE("church_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "church" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"timezone" text DEFAULT 'UTC' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "church_organization_id_slug_key" UNIQUE("organization_id","slug")
);
--> statement-breakpoint
ALTER TABLE "session" ADD COLUMN "active_church_id" text;--> statement-breakpoint
ALTER TABLE "church_app" ADD CONSTRAINT "church_app_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_app" ADD CONSTRAINT "church_app_enabled_by_user_id_fk" FOREIGN KEY ("enabled_by") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_member" ADD CONSTRAINT "church_member_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church_member" ADD CONSTRAINT "church_member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "church" ADD CONSTRAINT "church_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "church_app_church_id_idx" ON "church_app" USING btree ("church_id");--> statement-breakpoint
CREATE INDEX "church_member_church_id_idx" ON "church_member" USING btree ("church_id");--> statement-breakpoint
CREATE INDEX "church_member_user_id_idx" ON "church_member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "church_organization_id_idx" ON "church" USING btree ("organization_id");