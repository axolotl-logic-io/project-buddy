#!/usr/bin/env bash
set -euo pipefail

report="${RUNNER_TEMP:?}/npm-audit.json"
case "${1:-}" in
  scan)
    status=0
    mise run --quiet audit:dependencies -- --json > "$report" || status=$?
    # npm exits 1 both for findings and for registry errors. Only a valid
    # advisory report may open or update an issue.
    if ! total="$(jq -er 'select(.auditReportVersion == 2 and (.vulnerabilities | type == "object")) | .metadata.vulnerabilities.total | numbers' "$report")"; then
      echo "::error::npm audit did not return an advisory report (exit $status)." >&2
      exit 1
    fi
    if (( status > 1 )); then
      exit "$status"
    fi
    echo "npm audit reported $total vulnerable dependencies."
    if (( total > 0 )); then
      echo "findings=true" >> "$GITHUB_OUTPUT"
    fi
    ;;
  report)
    title='npm audit found vulnerable dependencies'
    body="$(mktemp)"
    trap 'rm -f "$body"' EXIT
    {
      printf 'npm audit reported vulnerable dependencies on %s at %s.\n\n' "$GITHUB_REF_NAME" "$GITHUB_SHA"
      jq -r '.metadata.vulnerabilities | to_entries[] | "- \(.key): \(.value)"' "$report"
      printf '\nDownload the npm-audit JSON artifact from the [workflow run](%s/%s/actions/runs/%s) for the advisories and affected packages.\n' "$GITHUB_SERVER_URL" "$GITHUB_REPOSITORY" "$GITHUB_RUN_ID"
    } > "$body"
    existing="$(gh issue list --state open --search "in:title \"$title\"" --json number,title |
      jq -r --arg title "$title" '[.[] | select(.title == $title)][0].number // empty')"
    if [[ -n "$existing" ]]; then
      gh issue edit "$existing" --body-file "$body"
    else
      gh issue create --title "$title" --body-file "$body"
    fi
    ;;
  *)
    echo "Usage: dependency-audit.sh <scan|report>" >&2
    exit 2
    ;;
esac
