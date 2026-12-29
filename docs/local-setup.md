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
| PostgreSQL | `localhost:5432` | `postgres` / `postgres` / `postgres` |
| Object storage | `http://localhost:8333` | SeaweedFS S3 gateway, bucket `sundae` |
| Storage cluster | `http://localhost:9333` | The SeaweedFS master's status page |
| Storage admin | `http://localhost:23646` | The SeaweedFS admin dashboard: file browser, buckets and users |

The first `mise run dev` takes a few minutes: the container installs the workspace into its own dependency volume, so Linux-built binaries never meet the ones `pnpm install` put on your host. Later runs reuse that volume and start in seconds.

The credentials in [`docker-compose.yml`](https://github.com/pewstack/sundae/blob/main/docker-compose.yml) and [`docker/seaweedfs/s3.json`](https://github.com/pewstack/sundae/blob/main/docker/seaweedfs/s3.json) are committed on purpose: they only ever reach a container on your machine. That includes the admin dashboard's `admin` / `sundae-local-admin-password`, which it needs before it will listen beyond loopback at all; override them with `S3_ADMIN_USER` and `S3_ADMIN_PASSWORD`. A deployment supplies its own, see [self-hosting](/self-hosting).

Stop the stack with `mise run dev:down`, or `mise run dev:reset` to throw away the database and everything in storage.

[Storybook](/contributing/components) runs on the host, where it needs no backing service: `mise run dev:storybook` serves it at `http://localhost:6006`.

## Without Docker

`mise run dev:pglite` runs the web app, Spotlight and Storybook on the host against a local [PGlite](https://pglite.dev) database in `local.db`. It is lighter and starts faster, which is why the tests and CI use it.

Uploads still work: anything run from the host gets `STORAGE_DRIVER=file`, which keeps them in `.storage` rather than reaching for a bucket. Point `S3_STORAGE_*` at a service of your own and set `STORAGE_DRIVER=s3` to use one instead.

Mise reinstalls dependencies when `package.json` or `pnpm-lock.yaml` changes.

::: tip
All available tasks are defined in `mise.toml`; list them with `mise tasks`.
:::

## Sample data

`mise run dev` seeds two sample accounts, an organization and two churches on every start where `DEMO_MODE` is `true` — the default for the Docker stack. Sign in as `editor@sundae.sample` or `reader@sundae.sample`, password `sundae-sample`.

When the deployment offers Planner, Riverside East and Riverside West each start with plans for the next two Sundays. The reader can open both orders. The editor can change either plan and fill the open sound engineer position on the first Sunday. If Songs is available, that Sunday’s order links to the church’s sample chart. Reseeding preserves edits to both plans.

Seeding is safe to repeat: it creates no duplicates and leaves any data you added yourself untouched, which is why the entrypoint reruns it on every container start rather than only the first. Run it by hand with `mise run db:seed`; it refuses to run when `NODE_ENV=production`.

`mise run db:reset-demo` does the opposite: it wipes every table first, then reseeds the same scenario. It only runs with `DEMO_MODE=true` set, which also shows the sample accounts on the sign-in screen — see [self-hosting](/self-hosting#demo-mode) for running it on a schedule.
