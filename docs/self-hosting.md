# Self-hosting

::: warning
Sundae is pre-v1. What follows is a reference deployment that works, not a supported product: there is no upgrade path between versions yet, and no backup tooling beyond the dumps and volumes below.
:::

[`docker-compose.prod-full.yml`](https://github.com/pewstack/sundae/blob/main/docker-compose.prod-full.yml) runs the three pieces a deployment needs — the web app, PostgreSQL and an S3-compatible object store — on a single host. It builds the image locally, so the machine needs Docker and a checkout of the repository.

## Set it up

Copy the template and fill in the required values. Keep the default [email settings](#email) to leave delivery off.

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

`storage-init` creates the bucket first, and the web app waits for it, then brings its own schema up to date before it starts serving. Repeat the same command to deploy a new revision.

`COMPOSE_PROFILES=s3` in the template starts the bundled object store. Leave it set for the default stack; clear it for either of the two cases below.

Only the web app publishes a port, and by default only on `127.0.0.1:3000`. Put a reverse proxy such as Caddy, nginx or Traefik in front of it to terminate TLS and forward to that address. The database and the object store are reachable on the compose network alone. Keep rate limiting enabled and protect access to server logs.

### Keep private URLs out of logs

Sundae filters private URLs from Next.js request logs and Sentry telemetry, including browser replay. Configure your reverse proxy, CDN and analytics tools separately. Exclude these paths and their query strings from access logs, request recording and caches, even when a URL is encoded.

- Exclude `/accept-invitation/<id>` in every locale, including paths such as `/fr/accept-invitation/<id>`. The `invitation` query parameter on sign-up and sign-in pages carries the same ID.
- `/api/auth/verify-email` and `/api/planner/calendar.ics` can carry access tokens.
- `/api/planner/media` and `/api/storage/org/<id>/church/<id>/planner-media/*` can expose upload details or private file identifiers.

Forward the original URL to Sundae so it can verify the token or authorize the file request.

## Transactional email {#email}

Email is optional. Under **Users → Invitations**, anyone with permission to invite can copy a pending invitation link and share it privately with the invited person. If delivery is off or fails, the form shows the link immediately. Reopen the invitation to copy it later, or cancel it to revoke access.

To enable email, set `NEXT_PUBLIC_APP_URL` to the public HTTPS origin recipients can open. Set `EMAIL_FROM` to one address your provider authorizes and choose an `EMAIL_DRIVER` in your secret store or `.env.production`. Both production Compose files read these settings at runtime. Recreate the web container after a change.

| `EMAIL_DRIVER` | Settings |
| --- | --- |
| `disabled` | Turns delivery off. No sender or credentials required. |
| `usesend` | [Verify your domain](https://docs.usesend.com/get-started/nodejs) and set `USESEND_API_KEY`. For [self-hosted useSend](https://docs.usesend.com/self-hosting/overview), set `USESEND_BASE_URL` to your API root including `/api`, for example `https://mail.example.org/api`. Leave it blank for useSend Cloud. |
| `smtp` | Set `SMTP_HOST` and optionally `SMTP_PORT` (default `587`). Set both `SMTP_USER` and `SMTP_PASSWORD` if your relay requires authentication. Sundae requires STARTTLS except on port `465`, where it uses implicit TLS. Set `SMTP_SECURE=true` to use implicit TLS on a custom port. |
| `resend` | [Verify the sending domain](https://resend.com/docs/dashboard/domains/introduction) and set `RESEND_API_KEY` to a sending-only key. |

Without an explicit driver, delivery stays off unless both `RESEND_API_KEY` and `EMAIL_FROM` are already set. Set `EMAIL_DRIVER=disabled` to turn delivery off while keeping credentials in place.

Sundae sends one plain-text message per recipient. For [useSend](https://docs.usesend.com/api-reference/emails/send-email) and [Resend](https://resend.com/docs/dashboard/emails/idempotency-keys), it retries transient errors up to twice with the same idempotency key. SMTP submits once because the relay may have accepted the message before a timeout. Check the provider’s delivery and bounce records before resending a message. Automated tests disable external delivery.

## Demo mode

Setting `DEMO_MODE=true` and restarting does two things: the sign-in screen shows the two sample accounts and their password, and `scripts/demo-reset.ts` is allowed to run. That script wipes every table and reseeds the same scenario `mise run db:seed` creates, so only turn this on for a public demo deployment, never one with real data.

Nothing in the stack schedules the reset. Add a daily cron entry on the host, reusing the `tools` service's image, which carries the source tree and dependencies the `production` web image does not:

```shell
0 3 * * * cd /path/to/sundae && docker compose --env-file .env.production -f docker-compose.prod-full.yml --profile tools run --rm tools pnpm exec tsx scripts/demo-reset.ts
```

## Bring your own services

Nothing ties the app to the bundled containers. Point `S3_STORAGE_ENDPOINT`, `S3_STORAGE_REGION`, `S3_STORAGE_BUCKET` and the two keys at AWS S3, Cloudflare R2, MinIO or any other S3-compatible service, set `S3_STORAGE_FORCE_PATH_STYLE=false` for AWS and R2, and clear `COMPOSE_PROFILES` so the bundled `storage` and `storage-init` services are left out. The same holds for `DATABASE_URL` and a managed PostgreSQL. The [backend comparison](/architecture/choosing-a-backend) weighs the usual candidates.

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
      NEXT_PUBLIC_APP_URL: ${NEXT_PUBLIC_APP_URL:?set NEXT_PUBLIC_APP_URL}
      EMAIL_DRIVER: ${EMAIL_DRIVER:-}
      EMAIL_FROM: ${EMAIL_FROM:-}
      USESEND_API_KEY: ${USESEND_API_KEY:-}
      USESEND_BASE_URL: ${USESEND_BASE_URL:-}
      SMTP_HOST: ${SMTP_HOST:-}
      SMTP_PORT: ${SMTP_PORT:-}
      SMTP_SECURE: ${SMTP_SECURE:-}
      SMTP_USER: ${SMTP_USER:-}
      SMTP_PASSWORD: ${SMTP_PASSWORD:-}
      RESEND_API_KEY: ${RESEND_API_KEY:-}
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

## Restricting a tenant to its own files

Uploads are filed under what owns them, so every object an organization holds sits beneath one prefix:

```
org/<organizationId>/logo/<digest>.webp
org/<organizationId>/church/<churchId>/logo/<digest>.webp
```

A bucket policy can therefore scope a credential to `org/<id>/*` and reach nothing else. On AWS or R2 that is an IAM policy on the `s3:prefix` condition; SeaweedFS grants per identity in the file at `S3_CONFIG_FILE`.

This is a second line of defence. The application does not rely on the policy to keep tenants apart: it derives every key from the organization it is saving and checks the prefix again on every read.

Within a tenant, access is decided per kind of object rather than per tenant: see [who may read an object](/architecture/storage#who-may-read-an-object).

## Back up and restore {#restore}

Back up the **whole Sundae database**. Songs relies on accounts, organization and church memberships, app settings, roles and grants in addition to its own tables. A single chart export cannot recover these relationships.

Uploaded files sit outside the database, in the object store. Under the compose file, two Docker volumes hold everything that cannot be rebuilt — `sundae-prod_postgres-data` and `sundae-prod_seaweed-data`, or `sundae-prod_storage-data` when `STORAGE_DRIVER=file` — but take the logical dump below alongside them, since a volume copy of a running cluster is not consistent.

Dump into a protected directory, with PostgreSQL client credentials the operator supplies securely. In the example below, `PGHOST`, `PGPORT` and `PGUSER` identify the server and operator, and `PGDATABASE` names the source database. Verify all four before starting, and use a fresh archive name for each backup.

```sh
umask 077
pg_dump --format=custom --file=sundae.dump "$PGDATABASE"
pg_restore --list sundae.dump
```

Treat dumps as sensitive. They include account data, song charts and authentication records. Encrypt and restrict backups, store a copy separately and test restores regularly. Keep database roles, database grants, deployment configuration and secrets separately. Unsaved tab recovery data and files on musicians’ devices are outside the database.

### Rehearse a restore

Use a restricted, isolated environment and a **new, empty database**. The following commands assume the administrative connection points at that environment. Stop on any error. The restore runs as the target owner and omits the original PostgreSQL ownership and access-control commands.

```sh
createdb sundae_restore
pg_restore --exit-on-error --single-transaction --no-owner --no-acl \
  --dbname=sundae_restore sundae.dump
```

Apply the target server’s database grants, point an isolated copy of the matching app build at the restored database and restart it. Keep traffic and outbound integrations isolated. Verify the migration journal and compare with records captured before the dump.

- Read the same arrangement as an editor and a reader. Check original line endings and accented lyrics, credits, author, dates and earlier revisions.
- Open a saved collection with a repeat. Compare order, revision IDs and each sounding key. Check that the library can be newer than the collection.
- Sign in as two different members and verify that each sees only their own capo and display settings.
- Verify the enabled apps, memberships and role grants in two churches. Confirm the reader still cannot publish or open another church’s restricted chart.

The development restore drill used PostgreSQL 16, two churches, two accounts, two published revisions, five collection entries pinned to the first revision, and personal settings. After a database restart, the original and restored Songs data matched. Repeat this drill with the actual deployment and backup system before relying on them.

For a real recovery, pause writes, preserve the current database, restore into a fresh target and complete the checks above before moving traffic. Keep the previous database available for rollback. Review restored sessions and any membership or permission changes made since the backup before allowing access.
