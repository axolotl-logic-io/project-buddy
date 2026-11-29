#!/usr/bin/env bash
# Print a Vercel deployment's JSON from the REST API:
#
#   .github/scripts/vercel-deployment.sh <url or host> [<seconds to wait>]
#
# The host may be a deployment's own URL or an alias such as the production
# domain. With a wait, it polls until the deployment is READY, ERROR or
# CANCELED, or the time runs out, and prints the last deployment answer;
# the caller checks .readyState. A 404 is retried while waiting, since
# a new deployment may take time to appear. Other errors fail the lookup.
# Needs VERCEL_TOKEN and VERCEL_ORG_ID (the team).
#
# The release and integration workflows use this rather than `vercel inspect`,
# which answers "User not found" with the workflows' token.
set -euo pipefail

host="${1:?usage: vercel-deployment.sh <url or host> [<seconds to wait>]}"
host="${host#https://}"
host="${host%%/*}"
wait_seconds="${2:-0}"
: "${VERCEL_TOKEN:?VERCEL_TOKEN is not set}"
: "${VERCEL_ORG_ID:?VERCEL_ORG_ID is not set}"

answer="$(mktemp)"
trap 'rm -f "$answer"' EXIT

fetch() {
  curl --silent --show-error --connect-timeout 5 --max-time 15 \
    --retry 3 --retry-max-time 15 --output "$answer" --write-out '%{http_code}' \
    -H "Authorization: Bearer $VERCEL_TOKEN" \
    "https://api.vercel.com/v13/deployments/$host?teamId=$VERCEL_ORG_ID"
}

deadline=$((SECONDS + wait_seconds))
while :; do
  http_status="$(fetch)"
  case "$http_status" in
    2??)
      state="$(jq -r '.readyState // empty' "$answer")"
      case "$state" in
        READY | ERROR | CANCELED) break ;;
      esac
      if ((SECONDS >= deadline)); then
        break
      fi
      ;;
    404)
      if ((SECONDS >= deadline)); then
        echo "Vercel deployment $host was not found (HTTP 404)" >&2
        exit 1
      fi
      ;;
    *)
      echo "Vercel deployment lookup for $host failed (HTTP $http_status)" >&2
      cat "$answer" >&2
      exit 1
      ;;
  esac
  remaining=$((deadline - SECONDS))
  if ((remaining > 10)); then
    remaining=10
  fi
  if ((remaining > 0)); then
    sleep "$remaining"
  fi
done
cat "$answer"
