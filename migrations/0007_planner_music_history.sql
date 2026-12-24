CREATE TABLE "planner_music_appearance" (
	"church_id" text NOT NULL,
	"plan_id" text NOT NULL,
	"service_id" text NOT NULL,
	"performed" boolean NOT NULL,
	"ordinal" integer NOT NULL,
	"song_id" text NOT NULL,
	"arrangement_id" text NOT NULL,
	"revision_id" text NOT NULL,
	"date" date NOT NULL,
	"instant" timestamp with time zone NOT NULL,
	"clock" text NOT NULL,
	CONSTRAINT "planner_music_appearance_pk" PRIMARY KEY("church_id","plan_id","service_id","performed","ordinal")
);
--> statement-breakpoint
ALTER TABLE "planner_music_appearance" ADD CONSTRAINT "planner_music_publication_fk" FOREIGN KEY ("church_id","plan_id") REFERENCES "public"."planner_publication"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "planner_music_appearance" ADD CONSTRAINT "planner_music_revision_fk" FOREIGN KEY ("church_id","revision_id") REFERENCES "public"."song_revision"("church_id","id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "planner_music_song_idx" ON "planner_music_appearance" USING btree ("church_id","song_id","performed","instant","plan_id","ordinal","service_id");--> statement-breakpoint
CREATE INDEX "planner_music_arrangement_idx" ON "planner_music_appearance" USING btree ("church_id","song_id","arrangement_id","performed","instant","plan_id","ordinal","service_id");--> statement-breakpoint
-- Publications and reports are serialized on the publication row. Replace
-- just that plan's locators, including on correction, undo and withdrawal.
CREATE FUNCTION planner_index_music(target_church text, target_plan text) RETURNS void
LANGUAGE sql AS $$
  DELETE FROM planner_music_appearance
  WHERE church_id = target_church AND plan_id = target_plan;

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
    AND NOT p.cancelled AND (NOT p.archived OR c.token IS NOT NULL);
$$;
--> statement-breakpoint
CREATE FUNCTION planner_refresh_music() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_TABLE_NAME = 'planner_publication' THEN
    PERFORM planner_index_music(NEW.church_id, NEW.id);
  ELSIF TG_OP = 'DELETE' THEN
    PERFORM planner_index_music(OLD.church_id, OLD.plan_id);
  ELSE
    PERFORM planner_index_music(NEW.church_id, NEW.plan_id);
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER planner_publication_music AFTER INSERT OR UPDATE ON planner_publication
  FOR EACH ROW EXECUTE FUNCTION planner_refresh_music();
--> statement-breakpoint
CREATE TRIGGER planner_completion_music AFTER INSERT OR UPDATE OR DELETE ON planner_completion
  FOR EACH ROW EXECUTE FUNCTION planner_refresh_music();
--> statement-breakpoint
DO $$ BEGIN
  PERFORM planner_index_music(church_id, id) FROM planner_publication;
END $$;
