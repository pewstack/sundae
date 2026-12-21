CREATE TABLE "planner_delivery" (
	"id" text PRIMARY KEY NOT NULL,
	"church_id" text NOT NULL,
	"position_id" text NOT NULL,
	"request_id" text NOT NULL,
	"reminder" boolean NOT NULL,
	"locale" text NOT NULL,
	"outcome" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);

--> statement-breakpoint
CREATE TABLE "planner_position" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"id" text NOT NULL,
	"name" text NOT NULL,
	"service_id" text,
	"user_id" text,
	"membership" text,
	"request_id" text,
	"status" text,
	"responded_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "planner_position_church_id_id_pk" PRIMARY KEY("church_id","id")
);

--> statement-breakpoint
CREATE TABLE "planner_unavailable" (
	"church_id" text NOT NULL,
	"user_id" text NOT NULL,
	"date" date NOT NULL,
	CONSTRAINT "planner_unavailable_church_id_user_id_date_pk" PRIMARY KEY("church_id","user_id","date")
);

--> statement-breakpoint
ALTER TABLE "planner_publication" ADD COLUMN "leaders" jsonb DEFAULT '{}'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_template" ADD COLUMN "positions" jsonb DEFAULT '[]'::jsonb NOT NULL;
--> statement-breakpoint
ALTER TABLE "planner_delivery" ADD CONSTRAINT "planner_delivery_position_fk" FOREIGN KEY ("church_id","position_id") REFERENCES "public"."planner_position"("church_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "planner_position" ADD CONSTRAINT "planner_position_plan_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_plan"("church_id","id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_church_id_church_id_fk" FOREIGN KEY ("church_id") REFERENCES "public"."church"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE "planner_unavailable" ADD CONSTRAINT "planner_unavailable_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE INDEX "planner_delivery_request_idx" ON "planner_delivery" USING btree ("church_id","request_id","created_at");
--> statement-breakpoint
CREATE INDEX "planner_position_plan_idx" ON "planner_position" USING btree ("church_id","plan_id");
--> statement-breakpoint
CREATE INDEX "planner_position_user_idx" ON "planner_position" USING btree ("church_id","user_id");
