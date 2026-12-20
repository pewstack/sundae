# Songs development plan

The [roadmap](./roadmap.md) defines what musicians should be able to do. This plan covers the next engineering milestone. Use GitHub issues for individual tasks and link them to the relevant [feature IDs](./features.md).

## M1. Shared song library

**First demonstration.** An editor saves a chart in North on a laptop. A reader opens North on a phone and finds the chart by a lyric. A member of South cannot read it, even with the link.

The dashboard prototype stores a collection in the browser for each account and church. Replace that storage for songs and drafts with server-backed records. Keep sample songs in the prototype. Never publish a browser’s private drafts or sample data into a church library automatically.

### Ownership and access

Use the [workspace in the URL](../../architecture.md#tenancy) to identify the organization and church. The web client verifies the session, membership, deployment offering, church app setting and [Song library permission](./features.md#s116) on every request. Pass verified identifiers to Songs. Scope queries to the church even when given a record ID.

| Record | What it holds | Who can change it |
| --- | --- | --- |
| Song | Church, title, writers, artist, language, credits, source and archive state | A library editor in that church |
| Arrangement | Parent song, name, chart source, original key, tempo and meter | A library editor in that church |
| Private draft | Church, author and work in progress, including untitled text | Only its author while they have Songs access in that church |

Readers can keep drafts. An editor can preview and copy their own draft into the library. Later edits to either copy stay separate. Explain the access limit before musicians store work and let them copy out their text while they have access.

### Order of work

| Task | Deliverable | Depends on |
| --- | --- | --- |
| 1. Define contracts | Describe library records, drafts, reads, changes and save failures in `src/apps/songs/src/contracts/`. | Existing Songs permissions |
| 2. Add storage | Define app-owned tables and relationships, export the schema and include a migration. Keep the original chart source. | 1 |
| 3. Implement queries | Read and write songs and arrangements within one church. Restrict draft operations to the verified author and church. | 2 |
| 4. Enforce access | Resolve the workspace again on reads and writes. Reject stale or unauthorized changes before calling the store. | 3 |
| 5. Connect the library | Have the dashboard host supply actions and data. Distinguish loading, empty, unavailable and failed states. | 4 |
| 6. Save songs | Create and edit a song with named arrangements. Show save failures and protect against overwriting a newer edit. | 5 |
| 7. Find songs | Search title, writer and lyrics across inline chords, punctuation and accents. Show the matching arrangement and excerpt. | 6 |
| 8. Protect drafts | Save, reopen and preview a private draft. Copy it to a new library record after checking write access. | 6 |
| 9. Archive and restore | Hide archived songs from ordinary search and restore them with their arrangements intact. | 6, 7 |
| 10. Run the demonstration | Rehearse the two-account scenario, then repeat after access changes and a server restart. | 7–9 |

Follow the [app package boundaries](../../architecture.md#what-a-client-lends-an-app). Songs owns validation, schema, queries and UI. The web client supplies authentication, navigation, server actions and the database and logger through `AppRuntime`.

### Verification

Write tests with each task. Use the final demonstration to check that the pieces work together.

- **Unit tests** beside the implementation cover lyric matching, draft copying and archive behavior. Keep the source unchanged when normalizing search text.
- **Integration tests** in `src/web/tests/` exercise two churches and two accounts. Try direct requests with a different church’s record ID, another author’s draft and a read-only account attempting to publish.
- **Browser tests** in `src/web/tests/` open the same song in separate sessions, switch churches in two tabs and retry a save after a permission change. Disable Songs in North and verify South still works.

Move to M2 when the [M1 checks](./roadmap.md#m1) pass. Record any remaining limitations in the relevant issues.

## What comes next

- **[M2 · Charts](./roadmap.md#m2)** adds ChordPro import and export, draft recovery and immutable published revisions. Separate setting the source key from transposing. Test a chart already in D and preserve comments and unfamiliar directives.
- **[M3 · Rehearsal](./roadmap.md#m3)** gives each appearance in a set its own identity, revision and performance key. Store capo and display preferences separately for each musician.
- **[M4 · Pilot](./roadmap.md#m4)** uses real rehearsals to prioritize fixes and verifies backup and recovery before release.

## Keeping the plan current

Break the active milestone into small issues. Give each a feature ID, a user outcome and a way to verify it. For example, an issue for [S020](./features.md#s020) could cover finding `[D]Lu[A]mière` with `lumiere`. Verify that the result shows the right arrangement and the saved chart is unchanged.

Use **Backlog → Ready → In progress → Review → Done** for tasks. One feature can span several issues. Update its [inventory status](./features.md) when the experience for musicians changes.

Review active issues and blockers weekly. At each milestone, demonstrate the outcome, record what musicians found difficult and detail the next milestone. After a release, revisit proposed targets using pilot feedback. Review the wider direction quarterly.
