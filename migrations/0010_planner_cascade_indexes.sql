-- Each deleted position or revision looks up its own dependent rows.
CREATE INDEX "planner_delivery_position_idx" ON "planner_delivery" USING btree ("church_id","position_id");--> statement-breakpoint
CREATE INDEX "planner_music_revision_idx" ON "planner_music_appearance" USING btree ("church_id","revision_id");
