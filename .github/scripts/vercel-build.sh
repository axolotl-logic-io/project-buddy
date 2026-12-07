#!/usr/bin/env bash
# Create a deployment from the workflow's GitHub commit and wait for its build.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
case "${1:-}" in
  production) ref=main ;;
  preview) ref="${GITHUB_HEAD_REF:?Expected a pull request head branch}" ;;
  *)
    echo "Usage: vercel-build.sh <production|preview>" >&2
    exit 2
    ;;
esac
: "${VERCEL_TOKEN:?VERCEL_TOKEN is not set}"
: "${VERCEL_ORG_ID:?VERCEL_ORG_ID is not set}"
: "${VERCEL_PROJECT_ID:?VERCEL_PROJECT_ID is not set}"
: "${GITHUB_REPOSITORY:?Expected a GitHub repository}"
: "${GITHUB_SHA:?Expected a GitHub commit SHA}"

# Vercel CLI uses autoAssignCustomDomains=false for --prod --skip-domain.
request="$(jq -n --arg project "$VERCEL_PROJECT_ID" \
  --arg org "${GITHUB_REPOSITORY%/*}" --arg repo "${GITHUB_REPOSITORY##*/}" \
  --arg ref "$ref" --arg sha "$GITHUB_SHA" \
  --arg environment "$1" '
  {
    name: $repo,
    project: $project,
    gitSource: {type: "github", org: $org, repo: $repo, ref: $ref, sha: $sha},
    meta: {githubCommitRef: $ref, githubCommitSha: $sha}
  } + if $environment == "production" then
    {target: "production", autoAssignCustomDomains: false}
  else {} end
')"

answer="$(mktemp)"
trap 'rm -f "$answer"' EXIT
# Vercel may have accepted the deployment even if the response is lost.
http_status="$(curl --silent --show-error --connect-timeout 5 --max-time 60 \
  --request POST --output "$answer" --write-out '%{http_code}' \
  -H "Authorization: Bearer $VERCEL_TOKEN" -H 'Content-Type: application/json' \
  --data-binary "$request" \
  "https://api.vercel.com/v13/deployments?teamId=$VERCEL_ORG_ID")"
case "$http_status" in
  2??) ;;
  *)
    echo "::error::Vercel could not create the deployment (HTTP $http_status)"
    jq -r '.error.message // empty' "$answer" >&2
    exit 1
    ;;
esac

url="$(jq -er '.url | strings | select(length > 0)' "$answer")"
url="${url#https://}"
echo "url=$url" >> "$GITHUB_OUTPUT"
echo "Deployment: https://$url"

deployment="$("$here/vercel-deployment.sh" "$url" 1200)"
state="$(jq -r '.readyState' <<< "$deployment")"
if [ "$state" != READY ]; then
  echo "::error::The deployment is $state, not READY"
  exit 1
fi
if ! jq -e --arg sha "$GITHUB_SHA" '.gitSource.sha == $sha' <<< "$deployment" > /dev/null; then
  echo "::error::Vercel built a different commit from $GITHUB_SHA"
  exit 1
fi
if [ "$1" = production ]; then
  if ! jq -e '.target == "production" and .readySubstate == "STAGED"' <<< "$deployment" > /dev/null; then
    echo "::error::Vercel did not stage the production deployment"
    exit 1
  fi
  id="$(jq -er '.id | strings | select(length > 0)' <<< "$deployment")"
  echo "id=$id" >> "$GITHUB_OUTPUT"
fi
