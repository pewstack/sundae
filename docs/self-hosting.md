# Self-hosting

::: warning
Sundae is pre-v1. Compatibility between prereleases is not guaranteed. [Back up the database and uploaded files](#restore) before upgrading. With Compose, do this before starting the new web image because it applies migrations on startup.
:::

[`docker-compose.prod-full.yml`](https://github.com/pewstack/sundae/blob/main/docker-compose.prod-full.yml) runs the three pieces a deployment needs — the web app, PostgreSQL and an S3-compatible object store — on a single host. It builds the image locally, so the machine needs Docker and a checkout of the repository.

## Set it up

Copy the template and fill in the required values:

```shell
cp .env.production.example .env.production
```

- `NEXT_PUBLIC_APP_URL` is the public URL the deployment serves on. It is inlined into the browser bundle at build time, so changing it later needs a rebuild.
- `BETTER_AUTH_SECRET` signs sessions and must be at least 32 characters: `openssl rand -base64 32`.
- `POSTGRES_PASSWORD`, `S3_STORAGE_ACCESS_KEY_ID` and `S3_STORAGE_SECRET_ACCESS_KEY` are yours to generate: `openssl rand -hex 16`. The two storage keys are read only when `STORAGE_DRIVER=s3`, which is the default.

Then write the storage identity file with the same key pair:

```shell
cp docker/seaweedfs/s3.prod.json.example docker/seaweedfs/s3.prod.json
```

Both files are gitignored. Compose refuses to start if any required value is missing, rather than falling back to something guessable.

Decide which apps the deployment offers in `settings.apps` in `sundae.config.ts` before building, and review `settings.allowSignup`. Both are read at build time.

## Run it

```shell
docker compose --env-file .env.production -f docker-compose.prod-full.yml up -d --build
```

The web container brings its own schema up to date before it starts serving, and `storage-init` creates the bucket first; the web app waits on the latter. Repeat the same command to deploy a new revision.

`COMPOSE_PROFILES=s3` in the template is what starts the bundled object store. Leaving it set is right for the default stack; the two sections below are the cases for clearing it.

Only the web app publishes a port, and by default only on `127.0.0.1:3000`. Put a reverse proxy such as Caddy, nginx or Traefik in front of it to terminate TLS and forward to that address. The database and the object store are reachable on the compose network alone. Keep rate limiting enabled, and protect access to server logs, which can include invitation links.

## Demo mode

Setting `DEMO_MODE=true` and restarting does two things: the sign-in screen shows the two sample accounts and their password, and `scripts/demo-reset.ts` is allowed to run. That script wipes every table and reseeds the same scenario `mise run db:seed` creates, so only turn this on for a public demo deployment, never one with real data.

Nothing in the stack schedules the reset. Add a daily cron entry on the host, reusing the `tools` service's image, which carries the source tree and dependencies the `production` web image does not:

```shell
0 3 * * * cd /path/to/sundae && docker compose --env-file .env.production -f docker-compose.prod-full.yml --profile tools run --rm tools pnpm exec tsx scripts/demo-reset.ts
```

## Bring your own services

Nothing ties the app to the bundled containers. Point `S3_STORAGE_ENDPOINT`, `S3_STORAGE_REGION`, `S3_STORAGE_BUCKET` and the two keys at AWS S3, Cloudflare R2, MinIO or any other S3-compatible service, set `S3_STORAGE_FORCE_PATH_STYLE=false` for AWS and R2, and clear `COMPOSE_PROFILES` so the bundled `storage` and `storage-init` services are left out. The same holds for `DATABASE_URL` and a managed PostgreSQL. The [backend comparison](/architecture#choosing-a-backend) weighs the usual candidates.

With both external, the deployment needs only the `web` service. The image already ships pre-built, so there is nothing left to `build`:

```yaml
services:
  web:
    image: ghcr.io/pewstack/sundae:${WEB_IMAGE_TAG:-latest}
    restart: unless-stopped
    ports:
      - '${WEB_BIND:-127.0.0.1}:${WEB_PORT:-3000}:3000'
    environment:
      DATABASE_URL: postgresql://${POSTGRES_USER:?set POSTGRES_USER}:${POSTGRES_PASSWORD:?set POSTGRES_PASSWORD}@${POSTGRES_HOST:?set POSTGRES_HOST}:${POSTGRES_PORT:-5432}/${POSTGRES_DB:?set POSTGRES_DB}
      BETTER_AUTH_SECRET: ${BETTER_AUTH_SECRET:?set BETTER_AUTH_SECRET}
      RESEND_API_KEY: ${RESEND_API_KEY:-}
      EMAIL_FROM: ${EMAIL_FROM:-}
      NEXT_PUBLIC_APP_URL: ${NEXT_PUBLIC_APP_URL:?set NEXT_PUBLIC_APP_URL}
      STORAGE_DRIVER: s3
      S3_STORAGE_ACCESS_KEY_ID: ${S3_STORAGE_ACCESS_KEY_ID:?set S3_STORAGE_ACCESS_KEY_ID}
      S3_STORAGE_SECRET_ACCESS_KEY: ${S3_STORAGE_SECRET_ACCESS_KEY:?set S3_STORAGE_SECRET_ACCESS_KEY}
      S3_STORAGE_ENDPOINT: ${S3_STORAGE_ENDPOINT:?set S3_STORAGE_ENDPOINT}
      S3_STORAGE_REGION: ${S3_STORAGE_REGION:-us-east-1}
      S3_STORAGE_BUCKET: ${S3_STORAGE_BUCKET:-sundae}
```

Put the `web` container on whatever network your reverse proxy already uses instead of publishing its port, and drop the `ports` block.

### Skip object storage entirely

A single-machine deployment can drop the storage service and keep uploads on the web container's own filesystem. In `.env.production`:

```shell
STORAGE_DRIVER=file
COMPOSE_PROFILES=
```

`FILE_STORAGE_DIRECTORY` defaults to `/data/storage`, which the compose file mounts from the `sundae-prod_storage-data` volume, so the files survive a redeploy. Back that volume up alongside the database. The `S3_STORAGE_*` values are not read in this mode and may be left empty.

This works on one machine only: a second web container would not see the first's uploads. Move to a bucket before scaling out.

## Planner uploads

For the [media library](./apps/planner/index.md#media), set `NEXT_PUBLIC_APP_URL` to the browser’s public origin. Allow raw POST bodies up to **256 MiB** at `/api/planner/media`. Forward the origin, cookies, content length and `X-Planner-*` headers. Adjust proxy timeouts and buffering for slow connections. Other server action limits stay unchanged.

Keep the bucket private. Forward cookies, query strings and byte ranges to `/api/storage/` and preserve response status, content disposition and cache headers. Bypass caching for `planner-media` objects. Test seeking and downloading with a volunteer account, then remove its access and confirm a fresh request returns 404. Exclude upload headers and file paths from analytics.

Allow space for each uploaded version. Protect uploaded documents like other private files and scan them according to your deployment policy. The format checks do not scan for malware. Back up the database and storage together. After a restore, verify a published file and its position restrictions. If an object deletion fails, restore storage connectivity and repeat **Delete version** in the library. Reconcile abandoned uploads and deleted church prefixes against the database before removing orphaned objects.

## Restricting a tenant to its own files

Uploads are filed under what owns them, so every object an organization holds sits beneath one prefix:

```
org/<organizationId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/logo/<digest>.webp
```

A bucket policy can therefore scope a credential to `org/<id>/*` and reach nothing else. On AWS or R2 that is an IAM policy on the `s3:prefix` condition; SeaweedFS grants per identity in the file at `S3_CONFIG_FILE`. The application does not rely on the policy to keep tenants apart — it derives every key from the organization it is saving and checks the prefix again on every read — so this is a second line rather than the first.

Within a tenant, access is decided per kind of object rather than per tenant: see [who may read an object](/architecture#who-may-read-an-object).

## Set up a Songs or Planner pilot

The steps below run the app from the checkout instead of the compose file above. The app configuration in steps 1 and 4 applies either way.

Use a persistent PostgreSQL database and a dedicated deployment of Sundae. The local build and browser tests start disposable databases. Keep the pilot separate from them.

1. Install Node.js 26 and pnpm as configured in the repository. Include `'planner'`, `'songs'` or both in `settings.apps` in `sundae.config.ts` before building. Review `settings.allowSignup` for the deployment.
2. Supply `DATABASE_URL` for your PostgreSQL database, a private random `BETTER_AUTH_SECRET` of at least 32 characters and the public HTTPS origin in `NEXT_PUBLIC_APP_URL`. Point the deployment at an object store with the `S3_STORAGE_*` values, or set `STORAGE_DRIVER=file` and a `FILE_STORAGE_DIRECTORY` that survives a restart. Provide these during build and at runtime. Keep rate limiting enabled. Verify the migration process uses the intended database, since the repository’s local mise environment points to localhost.
3. Review the [Planner migrations](#planner-migrations) and back up any existing installation. From the repository root, install the locked dependencies, apply all migrations, then build and start the web client.

   ```sh
   pnpm install --frozen-lockfile
   pnpm exec drizzle-kit migrate
   pnpm --dir src/web exec next build
   pnpm --dir src/web exec next start
   ```

4. Before enabling Planner, configure the [private calendar endpoint](./apps/planner/index.md#calendar). Preserve its query string for the app, exclude it from logs and analytics, and bypass shared caches. Follow the [recovery precautions](#return-to-service) for restored subscriptions.

5. Serve the app over HTTPS at the configured origin. Protect access to server logs and [configure email](#email) before inviting participants. In **Organization → Churches**, enable the selected apps for each pilot church. If using Planner, set the [Planner permissions](./apps/planner/index.md#set-up-your-church) for readers, editors and publishers. Confirm that readers can open a member link but cannot see drafts. If using [Songs](./apps/songs/index.md), grant **Song library** read or read and write separately and confirm a reader can open a chart but cannot change the library.

### Planner migrations

Fresh databases run `0000`–`0022`. An installation already at `0002_parallel_kate_bishop` (the church logo column) applies Planner migrations `0003`–`0022`, even if Planner is disabled.

| Migration | Change |
| --- | --- |
| `0003_planner` | Creates the tables for service types, templates, drafts, publications, scheduling, deliveries, calendar subscriptions and completion reports. |
| `0004_planner_position_group` | Adds a team label to volunteer positions. |
| `0005_planner_delivery_retry_at` | Records when the email provider allows another attempt. Existing deliveries leave this field empty. |
| `0006_planner_calendar_revision` | Adds calendar versions and timestamps. For plans with accepted replies, it uses the draft version and the latest acceptance time. |
| `0007_planner_music_history` | Indexes scheduled and performed library songs from existing publications and reports. Database triggers keep the history current. |
| `0008_planner_report_index` | Limits music history updates after a completion, correction or undo to the affected service time. |
| `0009_planner_delivery_payload` | Records a digest for new volunteer emails so retries can verify that the recipient and content still match. |
| `0010_planner_cascade_indexes` | Indexes deliveries by position and music history by song revision to speed up church deletion. |
| `0011_planner_permissions` | Expands existing Planner editor grants into separate [church permissions](./apps/planner/index.md#set-up-your-church), preserving publication, reporting and scheduling duties. |
| `0012_ministry_teams` | Adds church teams and Planner qualifications, service type links and optional links on plan positions. Existing labels, assignments and role grants stay intact. Configure [ministry teams](./apps/planner/index.md#ministry-teams) separately for each church. |
| `0013_planner_call_times` | Adds team and position call defaults, service subsets and individual attendance exceptions. |
| `0014_planner_communication` | Adds inbox messages, channel jobs, team rules, devices and notification preferences. Existing deliveries remain intact. No historical requests are resent. |
| `0015_planner_availability` | Adds serving preferences, availability rules and voluntary household links. Cross-church sharing starts disabled. |
| `0016_planner_signup` | Adds [signup sheets and substitutes](./apps/planner/index.md#signup), private decline reasons and optional team decline policies. Existing assignments and replies remain intact. All signup sheets start closed. |
| `0017_planner_automatic` | Records who declined a position and the original assignment for undoing an automatic scheduling run. Existing declines count toward replacement exclusions. |
| `0018_planner_reschedule` | Adds a private history of [schedule changes](./apps/planner/index.md#reschedule) and prior responses per plan version. Existing requests, replies and calendars stay intact. The migration sends no notifications. |
| `0019_planner_live` | Adds [Live](./apps/planner/index.md#live) runs, timing snapshots and backstage messages per church, plan and service start. No backfill or new grants for custom roles. |
| `0020_planner_media` | Adds church assets, immutable file versions and empty attachment lists to service types, plans, templates and publications. Existing custom roles receive no library access. |
| `0021_planner_notes` | Adds per-church [access limits](./apps/planner/index.md#limit-plan-access) and note categories, plus empty categorized note lists on drafts and publications. Existing note fields remain shared. Custom roles receive no private note grant. The migration records the current publication’s service type on each existing Live run so later service type changes cannot expose its frozen order. |
| `0022_planner_preset` | Adds private [Compare weeks](./apps/planner/index.md#staff-month) views and team lineups scoped to a church and current membership. Existing plans, responses and permissions are unchanged. Include the table in database backups. |

Live uses authenticated web requests about every two seconds per visible display and the PostgreSQL clock. Keep database time synchronized and allow these requests through the proxy. Unchanged polls return a clock sample and a revision marker. No additional worker, push provider or persistent connection is needed. Treat backups as private. Each run stores its frozen order, director and up to 30 recent messages. Deleting the parent publication removes the run.

Rehearse the upgrade on a restored copy and allow time for the music history backfill. If a prerelease used a different Planner migration sequence, preserve that database and start the pilot with a fresh one. Do not renumber migrations or rewrite the journal.

## Transactional email {#email}

Organization invitations, account verification emails, Planner scheduling requests and reminders can use [Resend](https://resend.com/docs/api-reference/emails/send-email). Keep both settings on the web server. The public app URL must point to the HTTPS origin members can open.

1. [Verify the sending domain](https://resend.com/docs/dashboard/domains/introduction) and configure its DNS records. Use a sending-only API key restricted to that domain.
2. Set `RESEND_API_KEY` in the deployment’s secret store and `EMAIL_FROM` to a single address on that domain, such as `planning@example.org`. Restart the web server. Never expose the key in client code or a public environment variable.
3. Before rollout, invite a consenting test account. Confirm that the link opens the correct organization. Have the volunteer verify their account email from **My schedule** before testing delivery. Request a position on an unpublished service, send a reminder and verify that the recipient can respond on a phone. Check provider delivery and bounce records. Provider acceptance alone cannot confirm inbox delivery.

Both production Compose files read the mail settings at runtime. Supply them through the shell or `.env.production`. To apply changes, run `docker compose up -d` with your usual `--env-file` and `-f` options. Compose recreates the web container without rebuilding the image.

Planner sends requests and reminders only to verified account addresses. Signed-in volunteers can request a verification link from **My schedule** when email is configured. Keep the token in `/api/auth/verify-email` out of proxy logs, caches and analytics.

If either setting is absent, invitations still appear under **Users → Invitations**. Share the invitation link privately with the invited address. Volunteers can respond to scheduling requests in **My schedule**. Check email settings and the provider’s domain, quota and suppression status if sending fails. After fixing the cause, retry the scheduling message or share the existing invitation link. Cancel a misdirected invitation.

Sundae sends one plain-text message per recipient. For timeouts, short rate limits and transient provider errors, it makes up to three attempts with the same [idempotency key](https://resend.com/docs/dashboard/emails/idempotency-keys). Resend retains these keys for 24 hours. An ambiguous timeout can mean the provider accepted the message. Check its delivery log before sending another reminder. Automated browser tests disable outbound email.

## Planner notification worker {#planner-notifications}

Apply [all migrations through `0022`](#planner-migrations) before updating the web server and notification worker. The inbox and replies work without external delivery. Individual request and reminder emails use the existing mail transport immediately. Bulk emails, rescheduling notices and reconfirmation requests, push, automatic reminders and staffing alerts require a scheduled job for external delivery. Automatic reminders and gap alerts start disabled for every team.

1. Generate a separate secret with `openssl rand -hex 32`. Put it in `PLANNER_JOB_SECRET` on the web server and the scheduler. Both production Compose files pass these settings at runtime. Restart the web service. Missing or incorrect credentials and deployments without Planner return 404.
2. Configure a timer or cron job to POST every minute. Use a protected environment file for both variables below, disable shell tracing, restrict access to the route and keep headers, bodies and subscription endpoints out of logs. For example, run this script from a timer with the environment already loaded.

```sh
#!/bin/sh
set -eu
printf 'Authorization: Bearer %s\n' "$PLANNER_JOB_SECRET" |
  curl --fail --silent --show-error --header @- --request POST \
    "${NEXT_PUBLIC_APP_URL%/}/api/planner/notifications"
```

3. Confirm a 200 response with aggregate outcomes. Each invocation checks eligible local start times and processes up to 50 channel jobs. Repeat while a backlog remains. Concurrent runs share leases. Allow two minutes to recover interrupted leases. Monitor overdue rows in `planner_outbox` by `available_at`, persistent `failed` outcomes and HTTP 503s. A worker catches up on missed reminders until the event starts. Queued deliveries expire after 23 hours. Failed jobs retry up to six attempts with increasing delays and respect outstanding email provider delays. Changed email payloads or revoked access retire an attempt. Provider acceptance does not guarantee delivery.
4. For Web Push, generate one VAPID pair per installation with `pnpm exec web-push generate-vapid-keys` from the web workspace. Set `PLANNER_PUSH_PUBLIC_KEY`, `PLANNER_PUSH_PRIVATE_KEY` and `PLANNER_PUSH_CONTACT` (an operator email address). Store the private key only on the server. Keep the keys stable across replicas and releases. Serve the manifest and worker at `/api/planner/manifest.webmanifest` and `/api/planner/push-worker` on the HTTPS application origin. Allow outbound HTTPS to the supported Google, Mozilla, Apple and Windows push services. Browsers must support service workers and notifications. Expired subscriptions returning 404 or 410 are removed. A new push subscription requires a user action.

Protect message history, device endpoints, subscription keys and job records like other private scheduling data. The dashboard lists recent entries. Older records remain in the database until removed by the operator or the owning account or church is deleted. Pause the job before restoring backups. Before resuming, reconcile restored memberships, preferences and pending deliveries, remove restored device registrations and ask members to subscribe again. Test recovery on an isolated instance with all outbound credentials unset.

## Back up and restore {#restore}

Back up the **whole Sundae database**. Planner and Songs rely on accounts, organization and church memberships, app settings, roles and grants in addition to their own tables. A single chart export cannot recover these relationships.

Uploaded files sit outside the database, in the object store. Under the compose file, two Docker volumes hold everything that cannot be rebuilt — `sundae-prod_postgres-data` and `sundae-prod_seaweed-data`, or `sundae-prod_storage-data` when `STORAGE_DRIVER=file` — but take the logical dump below alongside them, since a volume copy of a running cluster is not consistent.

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

Apply the target server’s database grants and restore the corresponding uploads to isolated storage. Point a copy of the matching app build at both restored services and restart it. Keep traffic and outbound integrations isolated. Verify the migration journal, compare records with those captured before the dump and open any restored logos through the app.

Check the apps you run.

- In Planner, compare the service types, templates, schedules, time zones and order with the originals. Check a service-specific item and chart pins. Open a plan with pending edits as an editor and its member link as a reader. Verify the approved key, publisher and time, and confirm the draft changes stay hidden. Check that archived member links remain unavailable.
- In Songs, read the same arrangement as an editor and a reader. Check original line endings and accented lyrics, credits, author, dates and earlier revisions.
- Open a saved collection with a repeat. Compare order, revision IDs and each sounding key. Check that the library can be newer than the collection.
- Sign in as two different members and verify that each sees only their own capo and display settings.
- Verify the enabled apps, memberships and role grants in two churches. Confirm the reader still cannot publish or open another church’s restricted chart.

### Development restore drills

- **Songs on PostgreSQL 16.** The drill used two churches, two accounts, two published revisions, five collection entries pinned to the first revision and personal settings. After a database restart, the original and restored Songs data matched.
- **Planner on PostgreSQL 17.12.** An isolated local database at migrations `0000`–`0007` held synthetic data with different draft and published titles, a pinned song revision, a template, an accepted position, a delivery, an unavailable date, a calendar subscription and a completion report. After a custom-format `pg_dump`, `pg_restore` into a new database and a repeat migration run, normalized schema and data dumps matched. The restored history contained both scheduled and performed appearances. Deleting the completion left one appearance, as expected for the published order.

These database drills leave deployment, file recovery, access controls and client behavior unverified. Rehearse with your own deployment and backup system before relying on them.

### Return to service

For a real recovery, pause writes, preserve the current database, restore into a fresh target and complete the checks above before moving traffic. Keep the previous database available for rollback. Review restored sessions and any membership or permission changes made since the backup. Invalidate restored Planner calendar subscriptions before allowing access, since the backup can revive revoked links. Have users generate fresh links.
