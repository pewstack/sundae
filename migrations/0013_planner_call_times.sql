ALTER TABLE "planner_plan" ADD COLUMN "team_calls" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "planner_template" ADD COLUMN "team_calls" jsonb DEFAULT '{}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "service_ids" jsonb;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "calls" jsonb;--> statement-breakpoint
ALTER TABLE "planner_position" ADD COLUMN "attendance" jsonb;--> statement-breakpoint
-- Existing services all have zero offset. Future publications index each local service date.
CREATE OR REPLACE FUNCTION planner_index_music(target_church text, target_plan text, target_service text DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
  DELETE FROM planner_music_appearance
  WHERE church_id = target_church AND plan_id = target_plan
    AND (target_service IS NULL OR service_id = target_service);

  INSERT INTO planner_music_appearance
    (church_id, plan_id, service_id, performed, ordinal, song_id, arrangement_id, revision_id, date, instant, clock)
  SELECT p.church_id, p.id, slot->>'id', entry.performed, entry.ordinal - 1,
    a.song_id, a.id, r.id, p.date + coalesce((slot->>'dayOffset')::int, 0),
    (p.date + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE p.timezone, slot->>'time'
  FROM planner_publication p
  CROSS JOIN LATERAL jsonb_array_elements(p.times) slot
  LEFT JOIN planner_completion c ON c.church_id = p.church_id AND c.plan_id = p.id AND c.service_id = slot->>'id'
  CROSS JOIN LATERAL (
    SELECT false AS performed, ordinal, item
    FROM jsonb_array_elements(p.service_order->'items') WITH ORDINALITY AS planned(item, ordinal)
    WHERE item->>'serviceIds' IS NULL OR item->'serviceIds' ? (slot->>'id')
    UNION ALL
    SELECT true, ordinal, item
    FROM jsonb_array_elements(c.songs) WITH ORDINALITY AS actual(item, ordinal)
    WHERE item->>'skipped' = 'false'
  ) entry
  JOIN song_revision r ON r.church_id = p.church_id AND r.id = entry.item->>'revisionId'
  JOIN song_arrangement a ON a.church_id = r.church_id AND a.id = r.arrangement_id
  WHERE p.church_id = target_church AND p.id = target_plan AND slot->>'kind' = 'service'
    AND (target_service IS NULL OR slot->>'id' = target_service)
    AND NOT p.cancelled AND (NOT p.archived OR c.token IS NOT NULL);
$$;
