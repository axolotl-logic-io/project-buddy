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
    deploy+=(--meta githubCommitRef=integration)
    ;;
  *)
    echo "Usage: vercel-build.sh <production|preview>" >&2
    exit 2
    ;;
esac
: "${VERCEL_TOKEN:?VERCEL_TOKEN is not set}"

deploy_json="$(mktemp)"
trap 'rm -f "$deploy_json"' EXIT
status=0
"${deploy[@]}" --meta "githubCommitSha=$GITHUB_SHA" \
  --token "$VERCEL_TOKEN" > "$deploy_json" || status=$?
# The CLI prints either the deployment or a status wrapping it.
url="$(jq -r '(.deployment // .).url // empty' "$deploy_json" 2>/dev/null || true)"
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
