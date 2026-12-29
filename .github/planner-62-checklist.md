# Planner split checklist for [PR #62](https://github.com/pewstack/sundae/pull/62)

Keep #62 in draft as the [reference implementation](https://github.com/pewstack/sundae/tree/f88477addf83fe6dc825846dc1a9802f12f2352a). Each checkbox represents one replacement PR. Add its link beside the branch name when it opens and check it off when it merges into `main`. The versions below label the order of review. The handbook tracks product releases separately.

## Shared infrastructure

Start each independent change from the latest `main`. Land the privacy filters before enabling email verification.

- [ ] **01 · Storage** — `feat/storage-streaming` [#105](https://github.com/pewstack/sundae/pull/105)\
  Stream uploads and support byte ranges in both file and S3 storage. Verify that whole-file reads still work.
- [ ] **02 · Telemetry** — `fix/telemetry-privacy` [#104](https://github.com/pewstack/sundae/pull/104)\
  Exclude verification, calendar and private media URLs from request logs, traces and browser replay. Keep ordinary requests visible.
- [ ] **03 · Email** — `feat/email-infrastructure` [#106](https://github.com/pewstack/sundae/pull/106)\
  Add optional delivery, account verification and organization invitations. Check the invitation link fallback when email is unavailable.

## Services and orders

- [ ] **04 · 1.0 Foundation** — `feat/planner-1.0-foundation` [#108](https://github.com/pewstack/sundae/pull/108)\
  Register Planner, add church time zones, service types and permissions, and verify tenant isolation. Include the [migration sequence](../docs/self-hosting.md#planner-migration), fresh installs and upgrade tests. Check which previously unshared edits become visible to readers after `0005`.
- [ ] **05 · 1.1 Services** — `feat/planner-1.1-services` [#109](https://github.com/pewstack/sundae/pull/109)\
  Create, edit, browse and archive dated services in list and calendar views. Verify that the same link shows the latest saved plan and stale edits cannot overwrite it.
- [ ] **06 · 1.2 Orders** — `feat/planner-1.2-orders`\
  Edit, reorder, time and print service items. Protect unsaved edits when navigation or a failed save interrupts the editor.
- [ ] **07 · 1.3 Templates** — `feat/planner-1.3-templates`\
  Reuse templates and copy plans or selected items. Editing a copy must leave its source unchanged.
- [ ] **08 · 1.4 Songs** — `feat/planner-1.4-songs`\
  Pin chart revisions, keys and rehearsal sequences. Verify that manual orders still work without Songs and revoked access hides protected details.
- [ ] **09 · 1.5 Media and notes** — `feat/planner-1.5-media`\
  Attach versioned files and restrict notes by audience. Recheck access on each download, including range requests.

## Volunteer scheduling

- [ ] **10 · 1.6 Teams** — `feat/planner-1.6-teams`\
  Manage ministries, team members, qualifications and positions within one church. Verify delegated leaders can manage only their teams.
- [ ] **11 · 1.7 Assignments** — `feat/planner-1.7-assignments`\
  Record availability, review candidates and assign duties. Recheck overlapping commitments when saving concurrent assignments.
- [ ] **12 · 1.8 My schedule** — `feat/planner-1.8-schedule`\
  Send in-app requests, accept or decline, fill openings and arrange substitutes. Verify the entire workflow with email disabled.
- [ ] **13 · 1.9 Schedule changes** — `feat/planner-1.9-rescheduling`\
  Reschedule and cancel services, preserve unaffected commitments and update calendar subscriptions. Verify revoked calendar links stop working.
- [ ] **14 · 1.10 Notifications** — `feat/planner-1.10-notifications`\
  Connect reminders, team messages, staffing alerts and push delivery to the [notification worker](../docs/self-hosting.md#planner-notifications). Test retries, duplicate prevention and withdrawn requests.

## Multi-week planning, history and Live

- [ ] **15 · 1.11 Compare weeks** — `feat/planner-1.11-overview`\
  Compare services, save views and preview bulk changes. Verify that only selected plans change.
- [ ] **16 · 1.12 Rotations** — `feat/planner-1.12-rotations`\
  Move assignments in the staffing matrix and suggest automatic rotations. Reject an outdated preview when eligibility changes.
- [ ] **17 · 1.13 Music history** — `feat/planner-1.13-history`\
  Record and correct performances, browse history and recall keys. Keep scheduled songs separate from confirmed performances.
- [ ] **18 · 1.14 Live** — `feat/planner-1.14-live`\
  Direct a service, follow it on a monitor and recover after disconnects. Verify that later edits leave a running order intact.

## Review and handoff

Keep one Planner PR in review and the next in development. Base dependent work on its parent branch. After a squash merge, rebase only the child commits onto the updated `main` branch. Retarget the child PR to `main` so CI runs.

Include each feature’s permissions, tests, translations, demo data and documentation in its PR. Keep Planner out of `settings.apps` by default during the split and test both enabled and disabled builds. Database migrations still run in either build.

After all 18 merges, compare the result with the reference implementation and record any deliberate differences. Confirm the rollout decision and outstanding [field checks](../docs/apps/planner/roadmap.md). Close #62 as superseded and link the replacement PRs.
