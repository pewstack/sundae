ALTER TABLE "planner_plan" ADD COLUMN "calendar_version" integer;--> statement-breakpoint
ALTER TABLE "planner_plan" ADD COLUMN "calendar_updated_at" timestamp with time zone;--> statement-breakpoint
-- Start existing subscriptions at the last draft version and latest accepted response.
UPDATE planner_plan AS plan
SET calendar_version = plan.version, calendar_updated_at = accepted.stamp
FROM (
  SELECT church_id, plan_id, date_trunc('second', max(responded_at)) AS stamp
  FROM planner_position
  WHERE status = 'accepted' AND responded_at IS NOT NULL
  GROUP BY church_id, plan_id
) AS accepted
WHERE plan.church_id = accepted.church_id AND plan.id = accepted.plan_id;
