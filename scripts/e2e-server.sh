#!/usr/bin/env bash
set -euo pipefail
dotenv -c -- drizzle-kit migrate
exec next "$1"
