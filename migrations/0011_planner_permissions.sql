-- Expand the old editor grant once. Future roles can grant each ability independently.
-- Only editors could use publication or scheduling, even if a reader had those flags.
UPDATE church_role
SET permission = (
  permission::jsonb
  || '{"planner.plans":["read"],"planner.drafts":["read","write"],
       "planner.creation":["write"],"planner.order":["write"],"planner.templates":["write"],
       "planner.serviceTypes":["write"],"planner.status":["write"],"planner.history":["read"]}'::jsonb
  || CASE WHEN permission::jsonb @> '{"planner.publication":["write"]}'
          THEN '{"planner.reports":["write"]}'::jsonb ELSE '{}'::jsonb END
  || CASE WHEN permission::jsonb @> '{"planner.scheduling":["write"]}'
          THEN '{"planner.scheduling":["read","write"],"planner.positions":["write"],
                 "planner.requests":["write"]}'::jsonb ELSE '{}'::jsonb END
)::text
WHERE permission::jsonb @> '{"planner.plans":["read","write"]}';
