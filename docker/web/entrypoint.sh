#!/usr/bin/env bash
# Development container only: reconcile the dependency volume with the
# bind-mounted lockfile, migrate, seed, then hand over to the Next.js dev server.
set -euo pipefail

pnpm install --frozen-lockfile

# Compose supplies DATABASE_URL, so this skips the `dotenv -c` wrapper the
# host-side `mise run db:migrate` task needs.
pnpm exec drizzle-kit migrate

# Fixed sample-account IDs make the seed idempotent, so this is safe on every
# restart: it only ever fills in what a fresh volume is still missing.
if [ "${NEXT_PUBLIC_DEMO_MODE:-false}" = "true" ]; then
  pnpm exec tsx scripts/seed.ts
fi

exec pnpm --filter @sundae/web exec next dev --hostname 0.0.0.0 --port 3000
