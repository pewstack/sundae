CREATE TABLE "planner_asset" (
  "church_id" text NOT NULL,
  "id" text NOT NULL,
  "title" text NOT NULL,
  "latest" integer NOT NULL,
  CONSTRAINT "planner_asset_church_id_id_pk" PRIMARY KEY ("church_id","id")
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
  CONSTRAINT "planner_file_church_id_id_pk" PRIMARY KEY ("church_id","id")
);
--> statement-breakpoint
ALTER TABLE "planner_asset" ADD CONSTRAINT "planner_asset_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade;
--> statement-breakpoint
ALTER TABLE "planner_file" ADD CONSTRAINT "planner_file_asset_fk" FOREIGN KEY ("church_id","asset_id") REFERENCES "public"."planner_asset"("church_id","id") ON DELETE cascade;
--> statement-breakpoint
CREATE UNIQUE INDEX "planner_file_version_idx" ON "planner_file" USING btree ("church_id","asset_id","revision");
--> statement-breakpoint
ALTER TABLE "planner_service_type" ADD COLUMN "media" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "media" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_template" ADD COLUMN "media" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "media" jsonb DEFAULT '[]'::jsonb NOT NULL;
