#!/usr/bin/env bash
# Deploy from the repository root and wait for the build to be ready.
# Publish the URL for failure reports even when Vercel reports a failed build.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
deploy=(vercel deploy --yes --json)
case "${1:-}" in
  production)
    deploy+=(--prod --skip-domain --meta githubCommitRef=main)
    ;;
  preview)
    deploy+=(--meta "githubCommitRef=${GITHUB_HEAD_REF:?Expected a pull request head branch}")
    ;;
  *)
    echo "Usage: vercel-build.sh <production|preview>" >&2
    exit 2
    ;;
esac
: "${VERCEL_TOKEN:?VERCEL_TOKEN is not set}"

work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT

status=0
for attempt in 1 2; do
  status=0
  "${deploy[@]}" --meta "githubCommitSha=$GITHUB_SHA" \
    --token "$VERCEL_TOKEN" > "$work/deploy.json" 2> "$work/deploy.err" || status=$?
  cat "$work/deploy.err" >&2
  # The CLI prints either the deployment or a status wrapping it. A URL
  # means Vercel accepted a deployment, so keep it for the failure report.
  url="$(jq -r '(.deployment // .).url // empty' "$work/deploy.json" 2>/dev/null || true)"
  if [[ "$status" -eq 0 || -n "$url" || "$attempt" -eq 2 ]] ||
    ! grep -Eiq '^Error: (fetch failed|Reached the max retries per request limit)' "$work/deploy.err"; then
    break
  fi
  echo "::warning::Vercel deploy hit a network failure. Retrying once."
done
url="${url#https://}"
if [ -n "$url" ]; then
  echo "url=$url" >> "$GITHUB_OUTPUT"
  echo "Deployment: https://$url"
fi
if [ "$status" -ne 0 ]; then
  echo "::error::vercel deploy failed with status $status"
  exit "$status"
fi
if [ -z "$url" ]; then
  echo "::error::vercel deploy printed no deployment URL"
  exit 1
fi

deployment="$("$here/vercel-deployment.sh" "$url" 1200)"
state="$(jq -r '.readyState' <<< "$deployment")"
if [ "$state" != READY ]; then
  echo "::error::The deployment is $state, not READY"
  exit 1
fi
if [ "$1" = production ]; then
  id="$(jq -er '.id | strings | select(length > 0)' <<< "$deployment")"
  echo "id=$id" >> "$GITHUB_OUTPUT"
fi
