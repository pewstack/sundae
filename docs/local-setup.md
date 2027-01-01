# Locally

Install [mise](https://mise.jdx.dev) and [Docker](https://docs.docker.com/get-started/get-docker/), then run:

```shell
mise install
pnpm install
mise run dev
```

That starts the whole stack in Docker, runs the database migrations on the way up, and seeds the sample scenario below on a fresh database:

| Service | Address | What it is |
| --- | --- | --- |
| Web app | `http://localhost:3000` | Next.js in development mode, hot reloading from your working copy |
| Mailpit | `http://localhost:8025` | Local inbox for all development email |
| PostgreSQL | `localhost:5432` | `postgres` / `postgres` / `postgres` |
| Object storage | `http://localhost:8333` | SeaweedFS S3 gateway, bucket `sundae` |
| Storage cluster | `http://localhost:9333` | The SeaweedFS master's status page |
| Storage admin | `http://localhost:23646` | The SeaweedFS admin dashboard: file browser, buckets and users |

The first `mise run dev` takes a few minutes: the container installs the workspace into its own dependency volume, so Linux-built binaries never meet the ones `pnpm install` put on your host. Later runs reuse that volume and start in seconds.

The credentials in [`docker-compose.yml`](https://github.com/pewstack/sundae/blob/main/docker-compose.yml) and [`docker/seaweedfs/s3.json`](https://github.com/pewstack/sundae/blob/main/docker/seaweedfs/s3.json) are committed on purpose: they only ever reach a container on your machine. That includes the admin dashboard's `admin` / `sundae-local-admin-password`, which it needs before it will listen beyond loopback at all; override them with `S3_ADMIN_USER` and `S3_ADMIN_PASSWORD`. A deployment supplies its own, see [self-hosting](/self-hosting).

Stop the stack with `mise run dev:down`, or `mise run dev:reset` to throw away the database and everything in storage.

[Storybook](/contributing/components) runs on the host, where it needs no backing service: `mise run dev:storybook` serves it at `http://localhost:6006`.

## Local email

The Docker stack sends every message to [Mailpit](https://mailpit.axllent.org/), even if your shell has credentials for a real provider. Use a test address such as `alex@example.test` and open `http://localhost:8025` to read the message and follow its links. The inbox clears when Mailpit stops. Messages stay local.

The inbox binds to loopback only. If port 8025 is busy, start the stack with `MAILPIT_PORT=8026 mise run dev`. SMTP stays inside Docker at `mailpit:1025`. Compose generates a certificate for STARTTLS and gives the web container only the public certificate. You don't need to install a certificate on your machine.

To check delivery, run this from the repository root while the stack is running. Look for **Mailpit check** in the inbox.

```shell
docker compose exec web node --import tsx --input-type=module -e '
  import { sendEmail } from "./src/web/src/libs/Email.ts";
  console.log(await sendEmail({
    to: "alex@example.test", subject: "Mailpit check", text: "Hello from Sundae!",
    idempotencyKey: crypto.randomUUID(),
  }));
'
```

## Without Docker

`mise run dev:pglite` runs the web app, Spotlight and Storybook on the host against a local [PGlite](https://pglite.dev) database in `local.db`. It is lighter and starts faster, which is why the tests and CI use it.

Uploads still work: anything run from the host gets `STORAGE_DRIVER=file`, which keeps them in `.storage` rather than reaching for a bucket. Point `S3_STORAGE_*` at a service of your own and set `STORAGE_DRIVER=s3` to use one instead.

Host development leaves email off by default. Set `EMAIL_DRIVER=disabled` to keep it off if you have provider credentials configured. To use a standalone [Mailpit with STARTTLS](https://mailpit.axllent.org/docs/configuration/smtp/), set `EMAIL_DRIVER=smtp`, `EMAIL_FROM=notifications@sundae.test`, `SMTP_HOST=localhost` and `SMTP_PORT=1025`. Set `NODE_EXTRA_CA_CERTS` to the path of the public certificate for `localhost` before starting the web app.

Mise reinstalls dependencies when `package.json` or `pnpm-lock.yaml` changes.

::: tip
All available tasks are defined in `mise.toml`; list them with `mise tasks`.
:::

## Sample data

`mise run dev` seeds two sample accounts, an organization and a church on every start where `DEMO_MODE` is `true` — the default for the Docker stack — so you can sign in and exercise both an editor and a read-only role without creating them by hand. Sign in as `editor@sundae.sample` or `reader@sundae.sample`, password `sundae-sample`.

Seeding is safe to repeat: it creates no duplicates and leaves any data you added yourself untouched, which is why the entrypoint reruns it on every container start rather than only the first. Run it by hand with `mise run db:seed`; it refuses to run when `NODE_ENV=production`.

`mise run db:reset-demo` does the opposite: it wipes every table first, then reseeds the same scenario. It only runs with `DEMO_MODE=true` set, which also shows the sample accounts on the sign-in screen — see [self-hosting](/self-hosting#demo-mode) for running it on a schedule.
