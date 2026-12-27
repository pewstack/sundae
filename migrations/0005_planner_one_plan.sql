-- A report belongs to the service that actually took place. A draft might already
-- have moved by the time the report was filed against the published schedule.
LOCK TABLE planner_plan, planner_publication, planner_completion, planner_live IN SHARE ROW EXCLUSIVE MODE;
--> statement-breakpoint
DO $$
DECLARE
  conflict record;
BEGIN
  SELECT c.church_id, c.plan_id, c.service_id INTO conflict
  FROM planner_completion c
  JOIN planner_plan p ON (p.church_id, p.id) = (c.church_id, c.plan_id)
  JOIN planner_publication pub ON (pub.church_id, pub.id) = (c.church_id, c.plan_id)
  WHERE NOT EXISTS (
    SELECT FROM jsonb_array_elements(pub.times) original, jsonb_array_elements(p.times) saved
    WHERE original->>'kind' = 'service' AND saved->>'kind' = 'service'
      AND original->>'id' = c.service_id AND saved->>'id' = c.service_id
      AND coalesce((original->>'minutes')::int, 60) = coalesce((saved->>'minutes')::int, 60)
      AND (pub.date + coalesce((original->>'dayOffset')::int, 0) + (original->>'time')::time) AT TIME ZONE pub.timezone
        = (p.date + coalesce((saved->>'dayOffset')::int, 0) + (saved->>'time')::time) AT TIME ZONE p.timezone
  ) LIMIT 1;
  IF FOUND THEN
    RAISE EXCEPTION 'Cannot match completed service % to its saved start and duration (church %, plan %)',
      conflict.service_id, conflict.church_id, conflict.plan_id
      USING HINT = 'Reconcile the service ID, start and duration with its completion report before upgrading.';
  END IF;
END;
$$;
--> statement-breakpoint
-- Settle the open interval just as endRun does. Keep matching runs, including their
-- frozen cues, director, messages and revision, exactly as they are.
DO $$
DECLARE
  ended_at bigint := floor(1000 * extract(epoch FROM clock_timestamp()));
BEGIN
  UPDATE planner_live l
  SET revision = gen_random_uuid()::text,
    run = CASE WHEN l.run->>'status' = 'running' AND l.run->>'index' IS NOT NULL THEN
      jsonb_set(l.run, ARRAY['items', l.run->>'index', 'elapsed'],
        to_jsonb(coalesce((l.run #>> ARRAY['items', l.run->>'index', 'elapsed'])::bigint, 0)
          + greatest(0, ended_at - (l.run->>'since')::bigint)))
      ELSE l.run END
      || jsonb_build_object('status', 'ended', 'since', ended_at, 'token', gen_random_uuid())
  FROM planner_plan p
  WHERE (p.church_id, p.id) = (l.church_id, l.plan_id) AND l.run->>'status' <> 'ended'
    AND (p.cancelled OR p.archived OR NOT EXISTS (
      SELECT FROM jsonb_array_elements(p.times) slot
      WHERE slot->>'kind' = 'service' AND slot->>'id' = l.service_id
        AND 1000 * extract(epoch FROM
          (p.date + coalesce((slot->>'dayOffset')::int, 0) + (slot->>'time')::time) AT TIME ZONE p.timezone) = l.start
    ));
END;
$$;
--> statement-breakpoint
ALTER TABLE planner_completion
  DROP CONSTRAINT planner_completion_publication_fk,
  ADD CONSTRAINT planner_completion_plan_fk FOREIGN KEY (church_id, plan_id)
    REFERENCES planner_plan (church_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE planner_live
  DROP CONSTRAINT planner_live_publication_fk,
  ADD CONSTRAINT planner_live_plan_fk FOREIGN KEY (church_id, plan_id)
    REFERENCES planner_plan (church_id, id) ON DELETE CASCADE;
--> statement-breakpoint
ALTER TABLE planner_music_appearance
  DROP CONSTRAINT planner_music_publication_fk,
  ADD CONSTRAINT planner_music_plan_fk FOREIGN KEY (church_id, plan_id)
    REFERENCES planner_plan (church_id, id) ON DELETE CASCADE;
--> statement-breakpoint
-- Replace the source of scheduled appearances while retaining per-service corrections.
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
  FROM planner_plan p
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
$$;--> statement-breakpoint
CREATE OR REPLACE FUNCTION planner_refresh_music() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'planner_plan' THEN
    IF TG_OP = 'INSERT' OR
      (OLD.service_order, OLD.times, OLD.date, OLD.timezone, OLD.cancelled, OLD.archived) IS DISTINCT FROM
      (NEW.service_order, NEW.times, NEW.date, NEW.timezone, NEW.cancelled, NEW.archived) THEN
      PERFORM planner_index_music(NEW.church_id, NEW.id);
    END IF;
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
$$;--> statement-breakpoint
CREATE TRIGGER planner_plan_music
  AFTER INSERT OR UPDATE OF service_order, times, date, timezone, cancelled, archived ON planner_plan
  FOR EACH ROW EXECUTE FUNCTION planner_refresh_music();
--> statement-breakpoint
-- The function clears stale rows too, including plans now empty or cancelled.
DO $$
BEGIN
  PERFORM planner_index_music(church_id, id) FROM planner_plan;
END;
$$;
--> statement-breakpoint
-- The table owns the old trigger and index. No dependent foreign keys remain.
DROP TABLE planner_publication;
--> statement-breakpoint
-- Cancellations used the same event prefix. Only publication notices and their
-- cascading outbox deliveries are obsolete.
DELETE FROM planner_notice WHERE content->>'kind' = 'publication';
--> statement-breakpoint
-- Reproduce effective rights. In particular a formerly unused plans.write or
-- management grant must not become active just because drafts are gone.
DO $$
DECLARE
  role_row record;
  previous jsonb;
  mapped jsonb;
  reads_plans boolean;
  reads_drafts boolean;
BEGIN
  FOR role_row IN SELECT id, permission FROM church_role FOR UPDATE
  LOOP
    -- The application denies malformed grants as a whole. Leave those roles denied.
    BEGIN
      previous := role_row.permission::jsonb;
    EXCEPTION WHEN invalid_text_representation THEN
      CONTINUE;
    END;
    IF jsonb_typeof(previous) <> 'object' THEN CONTINUE; END IF;
    IF EXISTS (
      SELECT FROM jsonb_each(previous)
      WHERE key = '' OR jsonb_typeof(value) <> 'array' OR NOT value <@ '["read","write"]'::jsonb
    ) THEN CONTINUE; END IF;

    reads_plans := previous @> '{"planner.plans":["read"]}';
    reads_drafts := reads_plans AND previous @> '{"planner.drafts":["read"]}';
    mapped := previous - ARRAY['planner.drafts', 'planner.publication', 'planner.plans', 'planner.archives'];
    IF reads_plans THEN
      mapped := mapped || '{"planner.plans":["read"]}'::jsonb;
    ELSE
      mapped := mapped - ARRAY['planner.reports', 'planner.history'];
    END IF;
    IF NOT reads_plans OR NOT previous @> '{"planner.live":["read"]}' THEN
      mapped := mapped - 'planner.live';
    END IF;
    IF reads_drafts THEN
      mapped := mapped || '{"planner.archives":["read"]}'::jsonb;
      IF previous @> '{"planner.drafts":["write"]}' THEN
        mapped := mapped || '{"planner.plans":["read","write"]}'::jsonb;
      END IF;
    ELSE
      mapped := mapped - ARRAY['planner.privateNotes', 'planner.media', 'planner.creation',
        'planner.order', 'planner.templates', 'planner.serviceTypes', 'planner.status'];
    END IF;
    IF NOT reads_drafts OR NOT previous @> '{"planner.scheduling":["read"]}' THEN
      mapped := mapped - ARRAY['planner.scheduling', 'planner.positions', 'planner.requests',
        'planner.teams', 'planner.teamAssignments', 'planner.teamRequests'];
    END IF;
    IF mapped <> previous THEN
      UPDATE church_role SET permission = mapped::text WHERE id = role_row.id;
    END IF;
  END LOOP;
END;
$$;
