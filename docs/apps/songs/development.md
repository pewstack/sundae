# Songs development plan

The first three [roadmap milestones](./roadmap.md#first-release) are implemented. The next step is a pilot with one or two churches. Automated tests and the database restore drill cover the technical workflow. The four rehearsals and the musicians’ review are still outstanding.

## Implementation and verification

| Milestone | What to exercise | Where to check |
| --- | --- | --- |
| [M1 · Library](./roadmap.md#m1) | Publish in North, find the chart from a second account, archive and restore the song. Reject South references, stale writes and requests after revocation. | `Library.test.ts`, `Songs.integ.ts` and `Songs.e2e.ts` |
| [M2 · Charts](./roadmap.md#m2) | Import, edit, transpose, print and export. Preserve syllables, accented words, unfamiliar directives and earlier versions. Recover from a failed save and a stale tab. | Chart, ChordPro and editing unit tests, `Chart.stories.tsx` and `Songs.e2e.ts` |
| [M3 · Rehearsal](./roadmap.md#m3) | Share a five-entry collection across three sessions. Repeat a song, change only that entry’s key and deliberately adopt a newer revision. Check stage controls and personal settings. | Rehearsal and wake lock unit tests, `Rehearsal.stories.tsx`, `Songs.integ.ts` and `Songs.e2e.ts` |
| [M4 · Recovery](./roadmap.md#m4) | Restore two churches into a fresh database and compare the Songs data each member can access after restart. | Restore integration test and [PostgreSQL backup drill](../../self-hosting.md#restore) |

Exercise the additional [pilot features](./roadmap.md#next) in `Songs.e2e.ts` and `Songs.integ.ts`. Check file access, offline collections, private chart and PDF marks, section order, practice controls, pedals and following a leader. For reporting, use a saved search to find a song with no recorded uses, log an occurrence, correct its counts and compare the exported CSV with the date totals.

Run `mise run test` for unit, component and Storybook tests. Use `mise run test:e2e` for the integrated flows. Test files live with the implementation in `src/apps/songs` and under `src/web/tests` for the web client. Run `mise run build-local` separately from the browser suite because both start a temporary database.

The preference concurrency test starts an isolated PostgreSQL server on a private Unix socket. It skips when local PostgreSQL server tools are unavailable or the test runs as root. The other Songs integration tests use PGlite.

### Ownership and access

The [web client](../../architecture.md#what-a-client-lends-an-app) supplies actions, navigation and the authenticated workspace. `SongsAccess.ts` verifies the original account, organization, church, deployment offering, enabled app and permissions on requests. The app validates changes at the store boundary. Reads return the church’s public collections, the signed-in user’s private collections and their own preferences.

- A song owns shared details and a version counter for concurrent writes. Each named arrangement points to its latest immutable revision. A shared credit change publishes matching revisions of sibling arrangements.
- New collections and duplicates default to private. The server assigns ownership to the signed-in creator. Only the owner can change visibility. Other editors can update a public collection while it stays public.
- A church admin can take ownership of a public collection only if its owner has left the church or organization, or deleted their account. Organization owners and admins have inherited church access. Losing Songs permissions alone leaves ownership intact. The server rechecks both memberships, visibility and version in one update. The claim keeps the collection public and preserves its entries.
- Private collections never transfer. Leaving keeps them linked to the account in case the owner returns. Account deletion clears `owner_id` and leaves private collections and entries inaccessible. They remain in storage until church deletion cascades to them. This also covers previously orphaned rows.
- Every collection entry has its own ID, revision, key and optional section order. The order stores zero-based indexes into the pinned chart after resolving linked choruses. Private notes use those source indexes. Stage navigation uses the occurrence index in the resulting order. Changing an entry requires the expected collection version. Archiving a song preserves rehearsed charts.
- Each attachment belongs to one church and revision. The chart snapshot includes its name, sounding key and either an HTTPS link or the object key, type and byte count. The server verifies the exact object against the attachment row and checks library access or the specified collection entry on every file request. Removing an attachment revokes the grant before deleting its bytes.
- Saved searches live in the member’s church preferences. Only an explicit save persists the query text. Collection downloads omit searches. Publishing stores tags parsed from the chart for filtering alongside key, meter and tempo before pagination.
- Usage records reference immutable revisions and have independent versions for corrections. Last use spans all arrangements of the song. A reader can review one active song at a time. Church-wide reports, writes and CSV downloads require edit access. CSV snapshots stay under the church’s `song-report` storage prefix, one file per editor: each export replaces that editor’s previous snapshot rather than adding to the prefix. The database holds the records for generating a fresh report.
- Interrupted edits stay in session storage scoped to the account, church and editor. They are outside database backups.
- PostgreSQL decides what a library page holds. Publishing stores the folded credits and lyrics of each revision beside its chart, and a `pg_trgm` index matches a partial word or a remembered phrase against them. A search, a key filter, favorites and a deep link each return one page of songs, so neither the chart text nor the number of songs in the church sets the size of a reply. The application re-reads only the open page to choose the lyric excerpt it shows. PGlite needs the extension at startup: `pglite-server -e pg_trgm`.
- An open editor or stage chart keeps its working version during background access checks. Use **Refresh** to fetch later changes. A lost session or revoked permission blocks new requests. Access changes cannot recall material already downloaded or printed.

## Four-rehearsal pilot {#pilot}

### Set up the deployment

Use a persistent PostgreSQL database and a dedicated deployment of Sundae, kept apart from the disposable databases the local build and browser tests start. The [self-hosting guide](../../self-hosting.md) covers the bundled compose stack; the steps below run the app from a checkout instead. The Songs configuration in steps 1 and 4 applies either way.

1. Install Node.js 24 and pnpm as configured in the repository. Include `'songs'` in `settings.apps` in `sundae.config.ts` before building, and review `settings.allowSignup` for the deployment.
2. Set the environment, during the build and at runtime:

   - `DATABASE_URL` for your PostgreSQL database.
   - `BETTER_AUTH_SECRET`, private and random, at least 32 characters.
   - `NEXT_PUBLIC_APP_URL`, the public HTTPS origin.
   - Either the `S3_STORAGE_*` values for an object store, or `STORAGE_DRIVER=file` with a `FILE_STORAGE_DIRECTORY` that survives a restart.

   Keep rate limiting enabled. Check that the migration runs against the intended database: the repository’s local mise environment points at localhost.
3. Back up an existing database first. From the repository root, install the locked dependencies, apply all migrations, then build and start the web client.

   ```sh
   pnpm install --frozen-lockfile
   pnpm exec drizzle-kit migrate
   pnpm --dir src/web exec next build
   pnpm --dir src/web exec next start
   ```

4. Serve the app over HTTPS at the configured origin. Protect access to server logs, which can include invitation links. In **Organization → Churches**, enable Songs for the pilot church and assign **Song library** read or read and write to the appropriate roles. Confirm a reader can open a published chart and cannot change the library.

### Run the rehearsals

Agree on an observer and a leader at each participating church. Gather music the church may use, a five-song rehearsal collection, an editor, two readers, their normal devices and a permitted paper fallback. Ask the leader to show their previous preparation process. Observe each rehearsal before offering help.

| Rehearsal | In addition to preparing, sharing and playing the whole collection |
| --- | --- |
| 1 | Import a real chart, find it by a remembered lyric on a phone and verify reader permissions. Record preparation time, corrections and tasks that required help. |
| 2 | Duplicate the collection and repeat an arrangement in a different key. Compare the guitarist’s capo, the pianist’s sounding key and the vocalist’s lyrics on screen and on paper. |
| 3 | Publish a revision after distributing the collection. Confirm the old part still opens, then adopt the update deliberately. Have three musicians navigate independently and find a late section. |
| 4 | Repeat the weekly workflow unaided, including any previous trouble spots. Review the [observations](./research.md#pilot-observations) with the musicians and agree on remaining problems. |

During the pilot, verify English and French charts on real phones, tablets and desktops. Include 320 px, 200% zoom, keyboard-only navigation, a screen reader and a physical A4 or Letter print. Confirm section names, control labels, focus, chord order, page breaks and screen wake behavior on supported devices. Test access changes and interrupted saves with designated test records outside rehearsal.

### Release decision

Record the build, rehearsal date, device, task, expected and observed behavior, help needed, impact and [feature ID](./features.md) for each finding. Keep private lyrics and participant details out of issue reports. Reproduce failures with fictional charts, add regression tests and repeat the affected workflow on phones and desktops after fixes.

Release only after four consecutive rehearsals, an operator restore check, review with musicians and resolution of critical data-loss or access problems. Record remaining limitations in the [user guide](./index.md) and [operating instructions](../../self-hosting.md). Use pilot evidence to prioritize [later proposals](./roadmap.md#next).
