#!/usr/bin/env bash
# Promote the candidate, wait for the production domain to serve it, then
# allow any legacy requests to finish before the workflow migrates.
# Set LIVE_ATTEMPTS and LIVE_DELAY_SECONDS to override the polling defaults.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
attempts="${LIVE_ATTEMPTS:-30}"
delay="${LIVE_DELAY_SECONDS:-10}"
: "${DEPLOYMENT_ID:?DEPLOYMENT_ID is not set}"
: "${DEPLOYMENT_URL:?DEPLOYMENT_URL is not set}"
: "${PRODUCTION_HOST:?PRODUCTION_HOST is not set}"

"$here/vercel-promote.sh" "$DEPLOYMENT_ID"
# Vercel may answer 202 before the domain moves.
for ((attempt = 1; attempt <= attempts; attempt++)); do
  live="$("$here/vercel-deployment.sh" "$PRODUCTION_HOST")"
  live_id="$(jq -r '.id' <<< "$live")"
  if [ "$live_id" = "$DEPLOYMENT_ID" ]; then
    echo "$PRODUCTION_HOST serves $DEPLOYMENT_URL"
    # A legacy build's requests in progress finish before Migrate.
    if [ "${DRAIN_SECONDS:-0}" -gt 0 ]; then
      echo "Waiting ${DRAIN_SECONDS}s for the legacy build's requests"
      sleep "$DRAIN_SECONDS"
    fi
    exit 0
  fi
  echo "Attempt $attempt: $PRODUCTION_HOST serves $live_id, not $DEPLOYMENT_ID"
  if ((attempt < attempts)); then
    sleep "$delay"
  fi
done
echo "::error::$PRODUCTION_HOST does not serve the new deployment"
exit 1
