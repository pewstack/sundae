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

exec node src/web/server.js
