-- Publications can change every service. A report affects only its own
-- planned and performed entries, including when undo hides an archived slot.
DROP FUNCTION planner_index_music(text, text);
--> statement-breakpoint
CREATE FUNCTION planner_index_music(target_church text, target_plan text, target_service text DEFAULT NULL) RETURNS void
LANGUAGE sql AS $$
  DELETE FROM planner_music_appearance
  WHERE church_id = target_church AND plan_id = target_plan
    AND (target_service IS NULL OR service_id = target_service);

  INSERT INTO planner_music_appearance
    (church_id, plan_id, service_id, performed, ordinal, song_id, arrangement_id, revision_id, date, instant, clock)
  SELECT p.church_id, p.id, slot->>'id', entry.performed, entry.ordinal - 1,
    a.song_id, a.id, r.id, p.date, (p.date + (slot->>'time')::time) AT TIME ZONE p.timezone, slot->>'time'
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
--> statement-breakpoint
CREATE OR REPLACE FUNCTION planner_refresh_music() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'planner_publication' THEN
    PERFORM planner_index_music(NEW.church_id, NEW.id);
    RETURN NULL;
  END IF;
  IF TG_OP = 'DELETE' OR (TG_OP = 'UPDATE' AND
      (OLD.church_id, OLD.plan_id, OLD.service_id) IS DISTINCT FROM
      (NEW.church_id, NEW.plan_id, NEW.service_id)) THEN
    PERFORM planner_index_music(OLD.church_id, OLD.plan_id, OLD.service_id);
  END IF;
  IF TG_OP <> 'DELETE' THEN
    PERFORM planner_index_music(NEW.church_id, NEW.plan_id, NEW.service_id);
  END IF;
  RETURN NULL;
END;
$$;
