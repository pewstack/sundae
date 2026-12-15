#!/usr/bin/env bash
set -euo pipefail
root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
(cd "$root/packages/core" && dotenv -c -- drizzle-kit migrate)
cd "$root/frontend"
exec next "$1"
