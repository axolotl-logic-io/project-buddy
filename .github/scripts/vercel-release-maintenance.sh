#!/usr/bin/env bash
# Change the production gate through Vercel's REST API and verify it through
# the actual deployments. The Release workflow runs this from the repo root.
set -euo pipefail

phase="${1:?usage: vercel-release-maintenance.sh close|verify|open}"
: "${VERCEL_TOKEN:?Missing VERCEL_TOKEN}"
# VERCEL_TOKEN is project-only, and a Global Config belongs to the team, so
# the release state is written with a team token.
: "${VERCEL_RELEASE_CONFIG_TOKEN:?Missing VERCEL_RELEASE_CONFIG_TOKEN}"
: "${VERCEL_ORG_ID:?Missing VERCEL_ORG_ID}"
: "${VERCEL_RELEASE_CONFIG_ID:?Missing VERCEL_RELEASE_CONFIG_ID}"
: "${VERCEL_AUTOMATION_BYPASS_SECRET:?Missing Vercel automation bypass secret}"
: "${DEPLOYMENT_ID:?Missing DEPLOYMENT_ID}"
: "${DEPLOYMENT_URL:?Missing DEPLOYMENT_URL}"
: "${PRODUCTION_HOST:?Missing PRODUCTION_HOST}"

api="https://api.vercel.com/v1/edge-config/$VERCEL_RELEASE_CONFIG_ID"
headers="$(mktemp)"
trap 'rm -f "$headers"' EXIT

set_state() {
  local state="$1"
  local payload
  payload="$(jq -cn --arg state "$state" '{items: [{operation: "upsert", key: "release", value: $state}]}')"
  curl --fail --silent --show-error --retry 3 --max-time 15 --output /dev/null \
    --request PATCH -H "Authorization: Bearer $VERCEL_RELEASE_CONFIG_TOKEN" \
    -H 'Content-Type: application/json' --data "$payload" \
    "$api/items?teamId=$VERCEL_ORG_ID"
}

probe() {
  local host="$1"
  shift
  status="$(curl --silent --show-error --max-time 10 --dump-header "$headers" \
    --output /dev/null --write-out '%{http_code}' "$@" "https://$host/login")" || return 1
  gate="$(awk 'tolower($1) == "x-project-buddy-release:" { print $2, $3 }' "$headers" | tr -d '\r')"
}

wait_for_gate() {
  local host="$1" expected="$2"
  shift 2
  for _ in $(seq 1 12); do
    if probe "$host" "$@" && [ "$status" = 503 ] && [ "$gate" = "$expected" ]; then
      return
    fi
    sleep 2
  done
  echo "::error::$host did not serve the expected upgrade response"
  exit 1
}

protection=(-H "x-vercel-protection-bypass: $VERCEL_AUTOMATION_BYPASS_SECRET")

case "$phase" in
  close)
    live_json="$(.github/scripts/vercel-deployment.sh "$PRODUCTION_HOST")"
    live_id="$(jq -er '.id' <<<"$live_json")"
    live_sha="$(jq -er '.meta.githubCommitSha | select(test("^[a-f0-9]{40}$"))' <<<"$live_json")"
    if ! git merge-base --is-ancestor "$live_sha" HEAD; then
      echo "::error::The candidate must include the live release commit."
      exit 1
    fi
    probe "$PRODUCTION_HOST" -H 'x-project-buddy-release-probe: 1'
    migrate=true
    if git diff --quiet "$live_sha" HEAD -- apps/web/drizzle; then
      migrate=false
    fi
    if [ "$migrate" = true ] && [ "${PRODUCTION_DATABASE_ISOLATED:-}" != true ]; then
      echo "::error::Isolate production database access before running a gated migration."
      exit 1
    fi
    # The live build's function limit, or Vercel's default when it sets none.
    duration="$(git show "$live_sha:apps/web/vercel.json" | jq -er '.functions["src/app/**/*"].maxDuration // 300 | numbers')"
    # A legacy live build serves no gate, so it can't be closed. It keeps
    # serving until the candidate goes live behind its own closed gate.
    legacy=false
    if [ "$status" = 200 ] && [ -z "$gate" ]; then
      legacy=true
    elif [ "$status" != 503 ] || [[ "$gate" != "$live_id "* ]]; then
      echo "::error::The live build could not confirm the current maintenance gate."
      exit 1
    else
      wait_for_gate "$DEPLOYMENT_URL" "$DEPLOYMENT_ID ${gate#* }" "${protection[@]}"
    fi

    state="closed:$DEPLOYMENT_ID"
    set_state "$state"
    wait_for_gate "$DEPLOYMENT_URL" "$DEPLOYMENT_ID $state" "${protection[@]}"
    # Allow for config propagation, config reads already in progress and
    # the previous build's function duration. A legacy build's requests
    # can only drain after the candidate goes live, so Go live waits.
    drain=0
    if [ "$legacy" = false ]; then
      wait_for_gate "$PRODUCTION_HOST" "$live_id $state"
      sleep "$((duration + 15))"
    elif [ "$migrate" = true ]; then
      drain="$((duration + 15))"
    fi
    {
      echo "migrate=$migrate"
      echo "drain=$drain"
    } >> "${GITHUB_OUTPUT:?Missing GITHUB_OUTPUT}"
    ;;
  verify)
    state="verify:$DEPLOYMENT_ID"
    set_state "$state"
    wait_for_gate "$PRODUCTION_HOST" "$DEPLOYMENT_ID $state"
    ;;
  open)
    state="open:$DEPLOYMENT_ID"
    set_state "$state"
    wait_for_gate "$PRODUCTION_HOST" "$DEPLOYMENT_ID $state" -H 'x-project-buddy-release-probe: 1'
    for _ in $(seq 1 12); do
      if probe "$PRODUCTION_HOST" && [ "$status" = 200 ]; then
        exit 0
      fi
      sleep 2
    done
    echo "::error::$PRODUCTION_HOST did not reopen after the release"
    exit 1
    ;;
  *)
    echo "Unknown maintenance phase: $phase" >&2
    exit 2
    ;;
esac
