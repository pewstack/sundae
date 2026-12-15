#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
(cd "$root/src/packages/core" && dotenv -c -- drizzle-kit migrate)
cd "$root/src/web"
exec next "$1"
