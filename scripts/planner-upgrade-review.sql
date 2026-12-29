-- Run on a restored 0003 or 0004 database before migrating. Return identifiers
-- and reasons for review only. Never export note text, names or file locations.
WITH review AS (
  SELECT p.church_id, p.id AS plan_id, p.date, p.cancelled,
    CASE WHEN old.id IS NULL THEN ARRAY['previously unshared'] ELSE
      array_remove(ARRAY[
        CASE WHEN (p.service_type_id, t.name) IS DISTINCT FROM
          (old.service_type_id, old.service_name) THEN 'service type' END,
        CASE WHEN (p.date, p.timezone, p.times, p.venue) IS DISTINCT FROM
          (old.date, old.timezone, old.times, old.venue) THEN 'schedule' END,
        CASE WHEN (p.title, p.theme, p.series, p.season, p.speaker, p.worship_leader, p.scripture) IS DISTINCT FROM
          (old.title, old.theme, old.series, old.season, old.speaker, old.worship_leader, old.scripture)
          THEN 'details' END,
        CASE WHEN p.notes <> old.notes OR old.extra_notes IS DISTINCT FROM coalesce((
          SELECT jsonb_agg(note ORDER BY n)
          FROM jsonb_array_elements(p.extra_notes) WITH ORDINALITY AS notes(note, n)
          WHERE note->>'audience' <> 'private'
        ), '[]'::jsonb) THEN 'shared notes' END,
        CASE WHEN p.service_order <> old.service_order THEN 'order or charts' END,
        -- Resolved names, roles and membership can change outside the plan version.
        CASE WHEN EXISTS (
          SELECT FROM jsonb_array_elements(p.service_order->'items') item
          WHERE item ?| ARRAY['memberId', 'positionId']
        ) THEN 'verify linked leaders' END,
        CASE WHEN (t.media || p.media) <> old.media THEN 'attachments' END,
        CASE WHEN (p.cancelled, p.archived) IS DISTINCT FROM (old.cancelled, old.archived)
          THEN 'visibility' END
      ], NULL) END AS reasons
  FROM planner_plan p
  JOIN planner_service_type t ON (t.church_id, t.id) = (p.church_id, p.service_type_id)
  LEFT JOIN planner_publication old ON (old.church_id, old.id) = (p.church_id, p.id)
  WHERE NOT p.archived
)
SELECT * FROM review WHERE cardinality(reasons) > 0 ORDER BY church_id, date, plan_id;
