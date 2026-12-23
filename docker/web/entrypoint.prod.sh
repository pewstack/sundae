#!/usr/bin/env bash
# Production container only: Next.js inlined NEXT_PUBLIC_APP_URL as the build-time
# placeholder everywhere it's referenced, including server-side code. Swap it for the
# real value this deployment sets at runtime before the server starts, so the same
# built image serves any domain. A locally built image that already carries a real
# URL (passed as a build arg) has no placeholder left to find, so this is a no-op.
set -euo pipefail

if [ -n "${NEXT_PUBLIC_APP_URL:-}" ]; then
  find src/web/.next -type f -name '*.js' -print0 \
    | xargs -0 -r sed -i "s#http://app-url-placeholder.invalid#${NEXT_PUBLIC_APP_URL}#g"
fi

# Brings the schema up to date before serving a single request. Idempotent and
# safe on every restart, including two containers starting at once: migrate.mjs
# holds a Postgres advisory lock around drizzle-kit so they serialize instead
# of racing each other.
(cd .migrate && node migrate.mjs)

exec node src/web/server.js
