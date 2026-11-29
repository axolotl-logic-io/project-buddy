#!/usr/bin/env bash
# Comment on the open failure issue for this commit, or create it.
set -euo pipefail

short_sha="${GITHUB_SHA::7}"
case "${1:-}" in
  production)
    title="Production release failed: $short_sha"
    ;;
  preview)
    title="Integration preview failed: $short_sha"
    ;;
  *)
    echo "Usage: report-deployment-failure.sh <production|preview>" >&2
    exit 2
    ;;
esac

production_report() {
  # A step stopped the release if it failed (a step past its own
  # timeout-minutes counts as failed) or was cancelled (the job hit
  # its time limit, or someone cancelled the run).
  stopped() { [ "$1" = failure ] || [ "$1" = cancelled ]; }
  verb_of() { if [ "$1" = cancelled ]; then echo "was cancelled"; else echo failed; fi; }
  if stopped "$BUILD"; then
    verb="$(verb_of "$BUILD")"
    step="Build (vercel deploy)"
    state="This run did not change the maintenance gate or migrate the database."
  elif stopped "$CLOSE"; then
    verb="$(verb_of "$CLOSE")"
    step="Show the upgrade page"
    state="This run did not migrate the database. Check the maintenance gate before serving traffic."
  elif stopped "$PROMOTE"; then
    verb="$(verb_of "$PROMOTE")"
    step="Go live (promote through Vercel's REST API)"
    state="Nothing was migrated, and the maintenance gate stays closed. Check the production assignment of deployment ${DEPLOYMENT_URL:-unknown} (${DEPLOYMENT_ID:-unknown id}) before retrying."
  elif stopped "$MIGRATE"; then
    verb="$(verb_of "$MIGRATE")"
    step="Migrate and verify the applied migration history"
    state="The new build is live and the maintenance gate stays closed. Check the step log and the applied migration history before retrying."
  elif stopped "$VERIFY"; then
    verb="$(verb_of "$VERIFY")"
    step="Allow release smoke checks"
    state="The maintenance gate stays closed to public requests. Check the gate and the promoted build."
  elif stopped "$SMOKE"; then
    verb="$(verb_of "$SMOKE")"
    step="Smoke test"
    state="The new build failed its smoke test. The maintenance gate stays closed to public requests."
  elif stopped "$REOPEN"; then
    verb="$(verb_of "$REOPEN")"
    step="Reopen production"
    state="The new build passed its smoke test. Check whether the maintenance gate reopened."
  else
    verb=failed
    step="Setup (checkout, mise or npm ci)"
    state="This run did not change production."
  fi
  echo "The release of $GITHUB_SHA $verb at step **$step**."
  echo
  echo "$state"
  echo
  echo 'A step that ran past its own time limit shows as failed, with "The action has timed out." in the run log.'
}

preview_report() {
  if [ "$BUILD" = failure ]; then
    step="1. Build the preview (vercel deploy)"
  elif [ "$SMOKE" = failure ]; then
    step="2. Smoke test"
  else
    step="Setup (checkout, mise or npm ci)"
  fi
  echo "The integration preview of $GITHUB_SHA failed at step **$step**. Production is unchanged. Do not merge a release PR for this commit until the preview passes."
}

repository="$GITHUB_SERVER_URL/$GITHUB_REPOSITORY"
body="$(mktemp)"
trap 'rm -f "$body"' EXIT
{
  if [ "$1" = production ]; then
    production_report
    deployment="- Deployment: ${DEPLOYMENT_URL:-none}"
    followup="Push a fix to main through a release PR, or rerun this workflow once the cause is fixed. A Vercel rollback restores the code but never the schema."
  else
    preview_report
    deployment="- Preview: ${DEPLOYMENT_URL:+https://$DEPLOYMENT_URL}"
    followup="Fix it with a PR into integration, or rerun the workflow if the cause was outside the code."
  fi
  echo
  echo "- Commit: $repository/commit/$GITHUB_SHA"
  echo "$deployment"
  echo "- Run: $repository/actions/runs/$GITHUB_RUN_ID (attempt $GITHUB_RUN_ATTEMPT)"
  echo
  echo "$followup"
} > "$body"

# Match the full title to avoid duplicates even if someone removed the label.
existing="$(gh issue list --state open \
  --search "\"$title\" in:title" --json number,title \
  | jq -r --arg title "$title" 'map(select(.title == $title)) | .[0].number // empty')"
if [ -n "$existing" ]; then
  gh issue comment "$existing" --body-file "$body"
else
  gh label create ops --color B60205 --description "Production operations" --force
  gh issue create --title "$title" --label ops --body-file "$body"
fi
