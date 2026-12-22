#!/usr/bin/env bash
# Development container only: reconcile the dependency volume with the
# bind-mounted lockfile, migrate, then hand over to the Next.js dev server.
set -euo pipefail

pnpm install --frozen-lockfile

# Compose supplies DATABASE_URL, so this skips the `dotenv -c` wrapper the
# host-side `mise run db:migrate` task needs.
pnpm exec drizzle-kit migrate

exec pnpm --filter @sundae/web exec next dev --hostname 0.0.0.0 --port 3000
