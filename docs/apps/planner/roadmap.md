# Planner release plan

A leader can prepare next Sunday's service, share it with church members, and change a key after rehearsal without losing the rehearsed version. Musicians, speakers and production volunteers follow the same published order on a phone or paper.

Planner is the optional app for [service plans and sets](../../roadmap.md#phase-4-service-plans-and-sets). Each church controls access. Use the same navigation, typography, compact rows, responsive details and keyboard interactions as [Songs](../songs/index.md), with the First Light pine palette.

See the [Planner handbook](./index.md) for setup, use, limitations and recovery.

| Milestone | Status |
| --- | --- |
| M1–M4 | Implemented in the web dashboard |
| M5 | Automated checks and pilot procedure in place. Field testing pending. |
| Planner 1.0 | Pending the four-service pilot and review of findings |
| Planner 1.1 | Volunteer scheduling implemented. Field verification pending. |
| Planner 1.2 | Multi-week planning and personal subscriptions implemented. Pilot pending. |
| Planner 1.3 | Music history, completion reports, key recall, rehearsal tools and Planner Live implemented. Field verification pending. |

## M1. Services and plans

Create service types and dated plans. Search by title or series, filter by service type and open a service from the calendar agenda. Record the service time zone, venue, theme, scripture, notes, service times, rehearsals and arrivals. Copy, cancel, archive or restore a plan.

**Ready when** a leader can prepare two Sunday services and a midweek rehearsal, open the saved draft on another device and copy it across a daylight saving change. A reader cannot see drafts. A different church cannot open the plan.

## M2. Order and templates

Add headings, general items, readings, manual songs and placeholders. Edit leaders, durations, transition cues, music and technical notes. Reorder by pointer or keyboard, repeat and remove items, and recalculate start and finish times for each service. Save a reusable template and use it to start a new plan.

**Ready when** a leader can add a baptism to the second service in one draft save, compare both finishes and reuse the order next week without modifying the original.

## M3. Songs and rehearsal

When Songs is available, choose an arrangement, published revision and performance key for each appearance. Import a collection once, preview charts and deliberately adopt revisions. Use the music view and Stage mode to see upcoming non-musical cues. Keep capo and display choices personal.

**Ready when** the same song can appear twice in different keys. Editing the library or source collection leaves both appearances unchanged. Disabling Songs hides charts while retaining the order, titles and keys. Authorized musicians can still use a rehearsed revision after archival.

## M4. Publishing and sharing

Preview the reader's view, publish an approved version, share a stable member link, print the full order and review subsequent changes before republishing. Show who published and when. Protect concurrent edits against lost updates.

**Ready when** a reader sees the previous published order while a leader edits. Republishing updates the same link. A reader can identify the key change and print the correct version. The link grants no access by itself.

## M5. Stabilization and pilot

Exercise the complete workflow with and without Songs, multiple churches, revoked access, narrow screens, keyboard navigation, multiple languages and printing. Document setup, recovery and release checks. Resolve critical defects before field testing.

### Automated release checks

Run from the repository root with Playwright Chromium installed. Use disposable databases and keep pilot records separate. The browser suite runs migrations and the web server against its own in-memory PGlite database on an available port.

1. Run `mise run check:types`, `mise run lint`, `mise run check:deps`, `mise run check:i18n` and `mise run docs:build`.
2. Run `mise run test --project=unit`, `mise run test --project=ui` and `mise run test --project=storybook` separately.
3. Run `mise run test:e2e --config=playwright.postgres.config.ts` as an unprivileged user with `initdb`, `pg_ctl` and `postgres` on `PATH` or in `pg_config --bindir`. Private PostgreSQL servers run the migration tests and the concurrency tests for Planner and Songs. The same job runs the Planner, Songs and seed suites once each against PGlite. No web server starts. Check `src/web/test-results/postgres.json` before the next run. CI uses PostgreSQL 16 and requires a nonempty run with zero skips.
4. Run `mise run build-local`, then `CI=true BETTER_AUTH_SECRET="$(openssl rand -hex 32)" mise run test:e2e --workers=1`. This uses the production build with outbound email disabled. CI mode excludes the database suites above. API tests run once. Browser scenarios run on Chromium for pull requests. Pushes to `main` add Firefox (`E2E_ALL_BROWSERS=true`).

Record the release candidate’s commit SHA and PostgreSQL version. Report passes, failures and skips by suite, separating integration tests from browser results. For the [Planner migration](../../self-hosting.md#planner-migration), record the clean install and the upgrade from a populated `0002` database separately. Verify that the church logo key survives the upgrade and a second migration run leaves the journal unchanged. Record the result of a [restore rehearsal](../../self-hosting.md#rehearse-a-restore) or mark it pending.

### Manual release checks

Check a populated desktop and a 320 px screen in all four locales. Use the keyboard to open a date, save an item, recover a conflicting edit and return to the same row. Print a multi-page publication from both Order and Music on A4 and Letter. Check all service times, one row per item, cues and publication details. Verify that private scheduling information stays off the page. Repeat the access checks with a second church, a revoked role and Songs disabled.

Track these field checks separately from the automated results.

| Pending check | Evidence to collect |
| --- | --- |
| [Live email](../../self-hosting.md#email) | Confirm inbox delivery of a request and reminder to a consenting volunteer, then follow the link and reply on a phone. |
| [External calendar sync](#multi-week-pilot) | Subscribe in an approved client. Observe updates after a role change, withdrawal and link revocation. Record refresh delays and any cached events without recording the URL. |
| [Church pilot](#pilot) | Observe four consecutive weekly plans in each church. Record preparation time, missed changes and recovery at every service time. |

### Four-service pilot {#pilot}

**Field results pending.** No congregation has participated yet. Use [the handbook](./index.md) on a persistent [pilot deployment](../../self-hosting.md), with backup and restore checks completed before entering real plans.

- Recruit one church with one weekly service and another with multiple times. Observe **four consecutive weekly plans in each church**, including every time on each date. Do not count two times on one Sunday as two weeks. Include a leader, publisher, musician, speaker and production volunteer in each church. Ask one musician serving both churches to use the same account.
- Before week one, agree on the start and end of preparation, record each leader’s usual preparation time and tools, and check membership and permissions using the participants’ own devices. Prepare a permitted fallback printout. Keep experiments with revoked access or deliberately wrong keys in a separate test plan.
- **Prepare each week.** Time the leader from opening or copying the plan to first publication. Include time spent in other documents and record interruptions separately. Review rehearsal and arrival times, service-specific items, target length and planned finish. Try both a template and a copy over the four weeks. Include one manual song and one repeated chart in different keys.
- **Rehearse.** Have a reader open the member link on a phone. Make an agreed change after rehearsal, verify the reader still sees the approved order and republish. Ask the reader to identify the change using the same link. Have the shared musician switch churches, check the arrangement, revision, sounding key, capo and display settings in each, then switch back.
- **Observe each service time.** Compare the live order, Stage cues and printed copy with the latest publication. Note missed changes, incorrect charts or keys, failed access and any separate document used. Record what people needed help with and how they recovered.
- **Debrief before the next date.** Ask what took extra time, which cue was hard to follow and why anyone left Planner. Review incidents with the church, retest fixes and record the affected weeks. Stop using the affected workflow for unauthorized access, lost data or an unreliable order. Use the agreed fallback while investigating.

Keep this log in a restricted location. Use one preparation record per church and date and one observation per service time. Record zero only for an observed absence of incidents. Leave unobserved values unknown. Keep names, links, notes and chart text out of the report.

| Record | Capture |
| --- | --- |
| Preparation | Church code, date, week 1–4, build, locale, devices, start, first publication, active minutes, interruptions, separate tools and reason |
| Service time | Start, expected and actual finish, publication time, missed changes, wrong chart or key, access problems, extra documents, impact and recovery |
| Shared musician | Both churches checked, expected and actual settings, discrepancies on return |
| Follow-up | Feedback, severity, owner, fix, retest date and outcome |

### Release decision

Review all eight weekly plans and their individual service times with both churches. Compare preparation times with each church’s baseline. Summarize incidents and separate-document use by church. Require an unaided prepare, rehearse, publish, update and print cycle in both churches, correct charts and settings across churches, and no unresolved critical defects. Repeat affected checks after fixes. Record the decision, remaining limitations and supporting observations separately from CI results before marking 1.0 released.

## Planner 1.1. Volunteer scheduling

Implemented for church accounts in the dashboard. [Schedule volunteers](./index.md#scheduling) explains permissions, requests, conflicts and recovery.

For [signup sheets and substitutes](./index.md#signup), open a single place and have two qualified volunteers claim it at once. Check coverage and both calendar feeds. Test declining with a private reason and reopening with notifications enabled. Ask a substitute, change their availability and verify they cannot confirm. Cancel the invitation and send another. Confirm that only the latest invitation transfers coverage and that the published order stays unchanged.

**Release check.** With Songs disabled, have a reader mark a rehearsal date unavailable. Review the warning in Teams. Assign them to one service and change the team. Verify that the assignment stays unsent. Send a request before publication and check the reader’s phone for the correct times and no private draft text. Remind, decline, replace and send again. Check that coverage rises only after acceptance. Link the position to an item and publish. Verify that a later replacement leaves the approved leader unchanged. Check that copies and templates keep groups and start with open positions and no messages. Repeat after withdrawing access and in another church. Test provider acceptance and failed delivery with a test transport.

### Rescheduling release check

[Reschedule an assigned plan](./index.md#reschedule) with two service starts, a pending volunteer and two confirmed volunteers. Excuse one person from the rehearsal before sending their invitation. Move only that rehearsal. Verify the excused person keeps their reply and receives no notice. Change availability on a second device during review and confirm that applying stops. Review the new warning, keep confirmations and compare the private calendar and approved copy. Repeat across a clock change, request reconfirmation and answer from the old screen before refreshing. Verify the new request survives and the calendar event returns on acceptance. Check that the reminder fires once at the new time, then republish. Record a completed service and verify its start and duration cannot move.

### Availability and household preferences

[Set availability](./index.md#availability) in two churches. Test an overnight rehearsal across a clock change, a recurring block, a monthly team limit and a rotation that exceeds it. Edit a block after accepting and verify the reply survives. Confirm a household link with a second account, revoke it and refresh an open candidate review. Check **All my churches** before enabling sharing. Enable both churches and verify that staff see only a generic warning. Disable one and repeat after removing and re-adding a membership.

### Communication

[Requests and messages](./index.md#messages) and the [notification worker](../../self-hosting.md#planner-notifications) are implemented. Pilot a multi-date request, a declined invitation, a rehearsal exception, a staffing gap and a republished cue. Verify the approved plan on a phone, test disabling one device and remove a team leader during a retry. Live provider and mobile delivery remain field checks.

### Ministry teams

[Permanent teams](./index.md#ministry-teams) use current church accounts. Verify a team shared between two service types with several leaders, a volunteer qualified for two roles and two people needed in one role. Rotate one place, deactivate a member, and confirm the candidate list changes without rewriting accepted assignments. Give one leader only scoped assignment access. Verify they cannot request replies, assign another team or staff a custom position carrying the same label. Remove and re-add a church membership and confirm the previous team membership is gone.

The automated tests use local accounts and disposable databases. Live delivery and volunteer experience still need field verification.

## Planner 1.2. Multi-week planning {#multi-week-pilot}

Implemented in the web dashboard with the existing Planner roles. [Plan several weeks](./index.md#multi-week) covers the workflow and limits. [Calendar setup](./index.md#calendar) covers the origin and proxy requirements. The release checks above include recurrence, service-specific readiness, version handling, private calendar responses, keyboard operation and narrow screens.

### Pilot walkthrough

Use disposable accounts and a private test installation. Never record the subscription URL. Use a calendar client approved by the church. Field verification remains pending.

1. With Songs disabled, make a template with two Sunday services, a Wednesday rehearsal, a service-specific position, one manual song and one unfilled opening slot. Plan four weeks around a clock change, including an existing date. Check each local start, skip and theme before creating drafts.
2. Compare with the prior period. Filter by series and season on a phone. Follow **Add song** to fill the opening, give each time a different closing song and return to the same cell. Copy one reading and confirm the source is unchanged. Enable Songs, copy a pinned chart and verify its version after a library edit. Publish one week and confirm that a reader sees only that week and no staffing information.
3. In **Services → Compare weeks**, save a named view, reopen it and follow a position link back and forth. Rotate two volunteers twice. Include an unavailable rehearsal, an overlap and an accepted position. Check that the warning keeps the private date hidden and the acceptance survives. Verify that workload includes weeks hidden by series or season, while copying and rotations use checked plans only. Exclude comparison dates. [Staff a month](./index.md#staff-month) using a complete team lineup, a drag between weeks and a move by keyboard on a phone. Attempt the same move in another session. Verify only one succeeds. Auto-schedule the gaps and review the consolidated recipients. Confirm volunteers receive nothing before sending.
4. Accept a request and subscribe. Check local display times, service scope and rehearsal grouping. Replace the link, then revoke the replacement. Confirm that old subscriptions cannot refresh. Repeat after withdrawing a role, disabling Planner and removing membership. Check another church for isolation.
5. Record the build, locale, viewport, count of changes, discrepancies and recovery steps. Stop the pilot for any unexpected disclosure, lost confirmation or schedule drift. A passing local test cannot establish how quickly a third-party calendar refreshes or removes cached events.

## Planner 1.3. Smarter music planning {#music-pilot}

[Prepare a song](./index.md#sequence), [confirm a service](./index.md#completion) and [review music history](./index.md#music-history) describe the implemented workflow and its limits. Follow the [self-hosting guide](../../self-hosting.md) to prepare a disposable installation before the pilot.

1. Prepare two service times with one repeated library song. Select an accepted leader, customize the second appearance, add a reference link and check the transition in Music, Stage and print. Make a template and verify the source chart.
2. Publish and record one skipped song and one addition. Correct the key on a second device. Confirm that Planner and Songs agree and that the approved order stays intact. Archive the completed plan and check the history again.
3. Publish a new revision. Compare the same leader with another member and another arrangement. Apply the suggested key once and dismiss it once. Verify the library and prior report.
4. Check a reader, another church, disabled Songs and disabled Planner. Confirm that links, charts and reports remain scoped. Repeat the manual workflow without Songs. Record discrepancies without including names or resource URLs.

### Live production pilot

Use a separate published plan with two service times. Have a director start [Live](./index.md#live) on a laptop. Follow the first time on a phone and both dedicated monitors. Verify that only backstage participants receive a cue and reply. Check the sightline and text size at the back of the room.

Pause, jump ahead, reconnect the phone and change directors. Confirm the second time remains unstarted. Compare the saved durations with a stopwatch and verify that the music report is unchanged. Record network delays, display issues and recovery steps without copying private messages.
