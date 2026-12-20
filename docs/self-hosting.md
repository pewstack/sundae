# Self-hosting

## Set up a Songs pilot

Use a persistent PostgreSQL database and a dedicated deployment of Sundae. The local build and browser tests start disposable databases. Keep the pilot separate from them.

1. Install Node.js 24 and pnpm as configured in the repository. Include `'songs'` in `settings.apps` in `sundae.config.ts` before building. Review `settings.allowSignup` for the deployment.
2. Supply `DATABASE_URL` for your PostgreSQL database, a private random `BETTER_AUTH_SECRET` of at least 32 characters and the public HTTPS origin in `NEXT_PUBLIC_APP_URL`. Provide these during build and at runtime. Keep rate limiting enabled. Verify the migration process uses the intended database, since the repository’s local mise environment points to localhost.
3. Back up an existing database first. From the repository root, install the locked dependencies, apply all migrations including `0001_songs.sql`, then build and start the web client.

   ```sh
   pnpm install --frozen-lockfile
   pnpm exec drizzle-kit migrate
   pnpm --dir src/web exec next build
   pnpm --dir src/web exec next start
   ```

4. Serve the app over HTTPS at the configured origin. Protect access to server logs, which can include invitation links. In **Organization → Churches**, enable Songs for the pilot church and assign **Song library** read or read and write to the appropriate roles. Confirm a reader can open a published chart and cannot change the library.
5. The old browser prototype has no automatic migration. Before retiring a prototype installation, let musicians copy any work they want to keep. They can paste it into a [private draft or new song](./apps/songs/index.md#write-a-draft-or-publish-a-song) in the intended church.

## Back up and restore {#restore}

Back up the **whole Sundae database**. Songs relies on accounts, organization and church memberships, app settings, roles and grants in addition to its own tables. A single chart export cannot recover these relationships.

Use a protected directory and PostgreSQL client credentials supplied securely by the operator. In this example, `PGHOST`, `PGPORT` and `PGUSER` identify the server and operator, and `PGDATABASE` names the source database. Verify them before starting. Use a fresh archive name for each backup.

```sh
umask 077
pg_dump --format=custom --file=sundae.dump "$PGDATABASE"
pg_restore --list sundae.dump
```

Treat dumps as sensitive. They include account data, private drafts and authentication records. Encrypt and restrict backups, store a copy separately and test restores regularly. Keep database roles, database grants, deployment configuration and secrets separately. Unsaved tab recovery data and files on musicians’ devices are outside the database.

### Rehearse a restore

Use a restricted, isolated environment and a **new, empty database**. The following commands assume the administrative connection points at that environment. Stop on any error. The restore runs as the target owner and omits the original PostgreSQL ownership and access-control commands.

```sh
createdb sundae_restore
pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
  --dbname=sundae_restore sundae.dump
```

Apply the target server’s database grants, point an isolated copy of the matching app build at the restored database and restart it. Keep traffic and outbound integrations isolated. Verify the migration journal and compare with records captured before the dump.

- Read the same arrangement as an editor and a reader. Check original line endings and accented lyrics, credits, author, dates and earlier revisions.
- Open a saved set with a repeat. Compare order, revision IDs and each sounding key. Check that the library can be newer than the set.
- Sign in as the draft author and a different member. Only the author should see the draft. Check personal capo and display settings separately.
- Verify the enabled apps, memberships and role grants in two churches. Confirm the reader still cannot publish or open another church’s restricted chart.

The development restore drill used PostgreSQL 16, two churches, two accounts, two published revisions, five set entries pinned to the first revision, a private draft and personal settings. After a database restart, the original and restored collections matched. Repeat this drill with the actual deployment and backup system before relying on them.

For a real recovery, pause writes, preserve the current database, restore into a fresh target and complete the checks above before moving traffic. Keep the previous database available for rollback. Review restored sessions and any membership or permission changes made since the backup before allowing access.
