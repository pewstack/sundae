# Planner split checklist for [PR #62](https://github.com/pewstack/sundae/pull/62)

Keep #62 in draft as the [reference implementation](https://github.com/pewstack/sundae/tree/f88477addf83fe6dc825846dc1a9802f12f2352a). Each checkbox represents one replacement PR. Add its link beside the branch name when it opens and check it off when it merges into `main`. The versions below label the order of review. The handbook tracks product releases separately.

## Shared infrastructure

Start each independent change from the latest `main`. Land the privacy filters before enabling email verification.

- [x] **01 · Storage** — `feat/storage-streaming` [#105](https://github.com/pewstack/sundae/pull/105)\
  Stream uploads and support byte ranges in both file and S3 storage. Verify that whole-file reads still work.
- [x] **02 · Telemetry** — `fix/telemetry-privacy` [#104](https://github.com/pewstack/sundae/pull/104)\
  Exclude verification, calendar and private media URLs from request logs, traces and browser replay. Keep ordinary requests visible.
- [ ] **03 · Email** — `feat/email-infrastructure` [#106](https://github.com/pewstack/sundae/pull/106)\
  Add optional delivery, account verification and organization invitations. Check the invitation link fallback when email is unavailable.

## Database changes

Start with the migrations on `main`, including `0003_famous_mephisto` for MCP. Generate each new migration from its parent’s schema. Include tables, columns, indexes, triggers, permissions and visibility rules in the first PR that uses them. Test both a fresh install and an upgrade from the populated parent schema, including a second run with no changes.

Readers see the latest saved version at the same plan link. Omit the experimental branch’s publication snapshots, grant conversion and upgrade scripts. Anyone who tested that branch should keep its database and uploads separate and start with a fresh database or a pre-Planner backup.

## Services and orders

- [ ] **04 · 1.0 Foundation** — `feat/planner-1.0-foundation` [#108](https://github.com/pewstack/sundae/pull/108)\
  Register Planner and add church time zones. Migration `0004` adds only `planner_service_type`. Grant read and write access to service types. Verify church isolation, stale saves and upgrades from `0003`.
- [ ] **05 · 1.1 Services** — `feat/planner-1.1-services` [#109](https://github.com/pewstack/sundae/pull/109)\
  Migration `0005` adds `planner_plan` linked to its church’s service type. Keep plan access separate from service type access. Grant plan creation, editing and archiving independently. Test agenda and calendar visibility, stable links, competing saves and preservation of existing service types and grants.
- [ ] **06 · 1.2 Orders** — `feat/planner-1.2-orders`\
  Add order data and editing permissions. Edit, reorder, time and print service items. Protect unsaved edits when navigation or a failed save interrupts the editor.
- [ ] **07 · 1.3 Templates** — `feat/planner-1.3-templates`\
  Add shared templates and their permissions. Copy plans or selected items and verify that editing a copy leaves its source unchanged.
- [ ] **08 · 1.4 Songs** — `feat/planner-1.4-songs`\
  Pin chart revisions, keys and rehearsal sequences in order items. Verify that manual orders still work without Songs and revoked access hides protected details.
- [ ] **09 · 1.5 Media and notes** — `feat/planner-1.5-media`\
  Add assets, file revisions, attachments, note categories and audience permissions. Recheck access on each download, including range requests.

## Volunteer scheduling

- [ ] **10 · 1.6 Teams** — `feat/planner-1.6-teams`\
  Add church teams, memberships, qualifications, team positions and service type links. Verify delegated leaders can manage only their teams.
- [ ] **11 · 1.7 Assignments** — `feat/planner-1.7-assignments`\
  Add plan positions, availability, unavailable dates, household preferences and team calls. Check concurrent assignments for conflicts and guard schedule edits that would invalidate commitments.
- [ ] **12 · 1.8 My schedule** — `feat/planner-1.8-schedule`\
  Add invitations, replies, openings, substitutes and in-app notices. Introduce service type and assignment restrictions with their settings UI. Test assigned-only visibility across links, lists and calendars for current, withdrawn and declined invitations, including changes to membership and qualifications. Verify the workflow with email disabled.
- [ ] **13 · 1.9 Schedule changes** — `feat/planner-1.9-rescheduling`\
  Add cancellation status, rescheduling history, calendar subscriptions and revision tracking. Preserve unaffected commitments and verify revoked calendar links stop working.
- [ ] **14 · 1.10 Notifications** — `feat/planner-1.10-notifications`\
  Add delivery preferences, communication rules, devices, the outbox and delivery records. Connect reminders, team messages, staffing alerts and push delivery to the [notification worker](../docs/self-hosting.md#planner-notifications). Test retries, duplicate prevention and withdrawn requests.

## Multi-week planning, history and Live

- [ ] **15 · 1.11 Compare weeks** — `feat/planner-1.11-overview`\
  Add saved comparison presets scoped to the church and user. Compare services and preview bulk changes. Verify that only selected plans change.
- [ ] **16 · 1.12 Rotations** — `feat/planner-1.12-rotations`\
  Move assignments in the staffing matrix and suggest automatic rotations. Reject an outdated preview when eligibility changes.
- [ ] **17 · 1.13 Music history** — `feat/planner-1.13-history`\
  Add completion reports, music appearances and history permissions. Backfill existing orders and test the indexing triggers on plan and report changes. Keep scheduled songs separate from confirmed performances, support corrections and key lookup, and protect completed service times.
- [ ] **18 · 1.14 Live** — `feat/planner-1.14-live`\
  Add Live runs, permissions and schedule safeguards. Direct a service, follow it on a monitor and recover after disconnects. Verify that later edits leave a running order intact.

## Review and handoff

Keep one Planner PR in review and the next in development. Base dependent work on its parent branch. After a squash merge, rebase only the child commits onto the updated `main` branch. Retarget the child PR to `main` so CI runs.

Include each feature’s permissions, tests, translations, demo data and documentation in its PR. Keep Planner out of `settings.apps` by default during the split and test both enabled and disabled builds. Database migrations still run in either build.

After all 18 merges, compare the result with the reference implementation and record any deliberate differences. Confirm the rollout decision and outstanding [field checks](../docs/apps/planner/roadmap.md). Close #62 as superseded and link the replacement PRs.
