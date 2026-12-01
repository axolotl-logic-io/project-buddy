#!/usr/bin/env bash
set -euo pipefail

: "${MIGRATION_BASE:?Set MIGRATION_BASE to the revision to upgrade from}"
base="$(git rev-parse --verify --end-of-options "$MIGRATION_BASE^{commit}")"
snapshot="$(mktemp -d)"
trap 'rm -rf "$snapshot"' EXIT

git -C ../.. archive "$base" apps/web/drizzle/ | tar -x -C "$snapshot"
MIGRATION_BASE_FOLDER="$snapshot/apps/web/drizzle" vitest run --config vitest.migration-upgrade.config.mts "$@"
