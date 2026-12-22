# Self-hosting

## Set up a Songs or Planner pilot

Use a persistent PostgreSQL database and a dedicated deployment of Sundae. The local build and browser tests start disposable databases. Keep the pilot separate from them.

1. Install Node.js 24 and pnpm as configured in the repository. Include `'planner'`, `'songs'` or both in `settings.apps` in `sundae.config.ts` before building. Review `settings.allowSignup` for the deployment.
2. Supply `DATABASE_URL` for your PostgreSQL database, a private random `BETTER_AUTH_SECRET` of at least 32 characters and the public HTTPS origin in `NEXT_PUBLIC_APP_URL`. Provide these during build and at runtime. Keep rate limiting enabled. Verify the migration process uses the intended database, since the repository’s local mise environment points to localhost.
3. Back up an existing database first. From the repository root, install the locked dependencies, apply all migrations, then build and start the web client. The `0002_planner` migration creates all Planner tables after `0001_songs`. If you tested a prerelease with separate Planner migrations, use a fresh database for the pilot.

   ```sh
   pnpm install --frozen-lockfile
   pnpm exec drizzle-kit migrate
   pnpm --dir src/web exec next build
   pnpm --dir src/web exec next start
   ```

4. Serve the app over HTTPS at the configured origin. Protect access to server logs and [configure email](#email) before inviting participants. In **Organization → Churches**, enable the selected apps for each pilot church. If using Planner, set the [Planner permissions](./apps/planner/index.md#set-up-your-church) for readers, editors and publishers. Confirm that readers can open a member link but cannot see drafts. If using [Songs](./apps/songs/index.md), grant **Song library** read or read and write separately and confirm a reader can open a chart but cannot change the library.

5. Before enabling Planner, configure the [private calendar endpoint](./apps/planner/index.md#calendar). Preserve its query string for the app, exclude it from logs and analytics, and bypass shared caches. Restoring an old database can restore revoked subscription hashes. Invalidate those subscriptions before putting a restored deployment back online and have users generate fresh links.

## Transactional email {#email}

Organization invitations, account verification emails, Planner scheduling requests and reminders can use [Resend](https://resend.com/docs/api-reference/emails/send-email). Keep both settings on the web server. The public app URL must point to the HTTPS origin members can open.

1. [Verify the sending domain](https://resend.com/docs/dashboard/domains/introduction) and configure its DNS records. Use a sending-only API key restricted to that domain.
2. Set `RESEND_API_KEY` in the deployment’s secret store and `EMAIL_FROM` to a single address on that domain, such as `planning@example.org`. Restart the web server. Never expose the key in client code or a public environment variable.
3. Before rollout, invite a consenting test account. Confirm that the link opens the correct organization. Request a position on an unpublished service, send a reminder and verify that the recipient can respond on a phone. Check provider delivery and bounce records. Provider acceptance alone cannot confirm inbox delivery.

Planner sends requests and reminders only to verified account addresses. Signed-in volunteers can request a verification link from **My schedule** when email is configured. Keep the token in `/api/auth/verify-email` out of proxy logs, caches and analytics.

If either setting is absent, invitations still appear under **Users → Invitations**. Share the invitation link privately with the invited address. Volunteers can respond to scheduling requests in **My schedule**. Check email settings and the provider’s domain, quota and suppression status if sending fails. After fixing the cause, retry the scheduling message or share the existing invitation link. Cancel a misdirected invitation.

Sundae sends one plain-text message per recipient. For timeouts, short rate limits and transient provider errors, it makes up to three attempts with the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Resend retains these keys for 24 hours. An ambiguous timeout can mean the provider accepted the message. Check its delivery log before sending another reminder. Automated browser tests disable outbound email.

## Back up and restore {#restore}

Back up the **whole Sundae database**. Planner and Songs rely on accounts, organization and church memberships, app settings, roles and grants in addition to their own tables. A single chart export cannot recover these relationships.

Use a protected directory and PostgreSQL client credentials supplied securely by the operator. In this example, `PGHOST`, `PGPORT` and `PGUSER` identify the server and operator, and `PGDATABASE` names the source database. Verify them before starting. Use a fresh archive name for each backup.

```sh
umask 077
pg_dump --format=custom --file=sundae.dump "$PGDATABASE"
pg_restore --list sundae.dump
```

Treat dumps as sensitive. They include account data, draft notes, song charts and authentication records. Encrypt and restrict backups, store a copy separately and test restores regularly. Keep database roles, database grants, deployment configuration and secrets separately. Unsaved tab recovery data and files on musicians’ devices are outside the database.

### Rehearse a restore

Use a restricted, isolated environment and a **new, empty database**. The following commands assume the administrative connection points at that environment. Stop on any error. The restore runs as the target owner and omits the original PostgreSQL ownership and access-control commands.

```sh
createdb sundae_restore
pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
  --dbname=sundae_restore sundae.dump
```

Apply the target server’s database grants, point an isolated copy of the matching app build at the restored database and restart it. Keep traffic and outbound integrations isolated. Verify the migration journal and compare with records captured before the dump.

Check the apps you run.

- In Planner, compare the service types, templates, schedules, time zones and order with the originals. Check a service-specific item and chart pins. Open a plan with pending edits as an editor and its member link as a reader. Verify the approved key, publisher and time, and confirm the draft changes stay hidden. Check that archived member links remain unavailable.
- In Songs, read the same arrangement as an editor and a reader. Check original line endings and accented lyrics, credits, author, dates and earlier revisions.
- Open a saved collection with a repeat. Compare order, revision IDs and each sounding key. Check that the library can be newer than the collection.
- Sign in as two different members and verify that each sees only their own capo and display settings.
- Verify the enabled apps, memberships and role grants in two churches. Confirm the reader still cannot publish or open another church’s restricted chart.

The development restore drill covered Songs only. It used PostgreSQL 16, two churches, two accounts, two published revisions, five collection entries pinned to the first revision, and personal settings. After a database restart, the original and restored Songs data matched. Repeat this drill with the actual deployment and backup system before relying on them.

For a real recovery, pause writes, preserve the current database, restore into a fresh target and complete the checks above before moving traffic. Keep the previous database available for rollback. Review restored sessions and any membership or permission changes made since the backup before allowing access.
