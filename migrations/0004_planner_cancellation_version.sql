-- Some databases ran 0003 before it included the cancellation version used by the inbox.
ALTER TABLE "planner_plan" ADD COLUMN IF NOT EXISTS "cancellation_version" integer;
