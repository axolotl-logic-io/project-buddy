#!/usr/bin/env bash
# Run the deployment scripts with stand-ins for Vercel and GitHub on PATH.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

cat > "$work/bin/curl" <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
output=
method=GET
connect_timeout=
max_time=
while [ "$#" -gt 1 ]; do
  case "$1" in
    --output) output="$2"; shift ;;
    --request) method="$2"; shift ;;
    --data-binary) printf '%s\n' "$2" > "$FAKE_DIR/deploy-request.json"; shift ;;
    --connect-timeout) connect_timeout="$2"; shift ;;
    --max-time) max_time="$2"; shift ;;
  esac
  shift
done
printf '%s\n' "$method $1" >> "$FAKE_DIR/events"
case "$method $1" in
  'POST https://api.vercel.com/v13/deployments?teamId=team_test')
    [ "${connect_timeout:-0}" -gt 0 ]
    [ "${max_time:-0}" -gt 0 ]
    printf '%s' "${FAKE_DEPLOY:-}" > "$output"
    printf '%s' "${FAKE_DEPLOY_HTTP:-200}"
    exit "${FAKE_DEPLOY_EXIT:-0}"
    ;;
  'POST https://api.vercel.com/v10/projects/prj_test/promote/dpl_new?teamId=team_test')
    printf '{}' > "$output"
    printf '%s' "${FAKE_PROMOTE_HTTP:-202}"
    ;;
  'GET https://api.vercel.com/v13/deployments/'*'?teamId=team_test')
    [ "${connect_timeout:-0}" -gt 0 ]
    [ "${max_time:-0}" -gt 0 ]
    call="$(awk '/^GET / { count++ } END { print count }' "$FAKE_DIR/events")"
    reply="$(sed -n "${call}p" "$FAKE_DIR/replies")"
    [ -n "$reply" ]
    printf '%s' "${reply#* }" > "$output"
    printf '%s' "${reply%% *}"
    ;;
  *) echo "Unexpected request: $method $1" >&2; exit 1 ;;
esac
FAKE

cat > "$work/bin/sleep" <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
printf 'sleep %s\n' "$1" >> "$FAKE_DIR/events"
FAKE

cat > "$work/bin/gh" <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$*" >> "$FAKE_DIR/gh.log"
case "$1 $2" in
  'issue list')
    for arg in "$@"; do
      [ "$arg" != --label ]
    done
    printf '%s\n' "${FAKE_ISSUES:-[]}"
    ;;
  'label create')
    if [ "${FAKE_LABEL_EXIT:-0}" -ne 0 ]; then
      echo "HTTP 401: Bad credentials" >&2
      exit "$FAKE_LABEL_EXIT"
    fi
    ;;
  'issue comment'|'issue create')
    while [ "$1" != --body-file ]; do
      shift
    done
    cp "$2" "$FAKE_DIR/issue.md"
    ;;
  *) exit 1 ;;
esac
FAKE

chmod +x "$work/bin/"*
export PATH="$work/bin:$PATH" FAKE_DIR="$work"
export VERCEL_TOKEN=test-token VERCEL_ORG_ID=team_test VERCEL_PROJECT_ID=prj_test
export GITHUB_HEAD_REF=feature/test-preview
export GITHUB_SHA=abcdef123456 GITHUB_OUTPUT="$work/github-output"
export GITHUB_SERVER_URL=https://github.example GITHUB_REPOSITORY=owner/repo
export GITHUB_RUN_ID=123 GITHUB_RUN_ATTEMPT=2
export DEPLOYMENT_ID=dpl_new DEPLOYMENT_URL=new.example.test
export PRODUCTION_HOST=live.example.test
export LIVE_ATTEMPTS=2 LIVE_DELAY_SECONDS=3 DRAIN_SECONDS=17
export BUILD=success CLOSE=success PROMOTE=cancelled MIGRATE=skipped
export VERIFY=skipped SMOKE=skipped REOPEN=skipped

run() {
  rm -f "$GITHUB_OUTPUT" "$work/events" "$work/gh.log" "$work/issue.md" "$work/deploy-request.json"
  code=0
  "$@" > "$work/out" 2> "$work/err" || code=$?
}

fail() {
  echo "FAIL: $*" >&2
  cat "$work/out" "$work/err" >&2
  exit 1
}

ready='200 {"id":"dpl_new","readyState":"READY"}'
old='200 {"id":"dpl_old","readyState":"READY"}'
missing='404 {"error":{"message":"not found"}}'
production_ready='200 {"id":"dpl_new","readyState":"READY","readySubstate":"STAGED","target":"production","gitSource":{"sha":"abcdef123456"}}'
preview_ready='200 {"id":"dpl_new","readyState":"READY","gitSource":{"sha":"abcdef123456"}}'
deploy='{"url":"new.example.test"}'
printf '%s\n' "$missing" '200 {"readyState":"BUILDING"}' "$production_ready" > "$work/replies"
run env FAKE_DEPLOY="$deploy" bash "$here/vercel-build.sh" production
[ "$code" -eq 0 ] || fail "the production build should wait through a brief 404"
jq -e --arg sha "$GITHUB_SHA" '
  .project == "prj_test" and .target == "production" and .autoAssignCustomDomains == false
  and .gitSource == {type: "github", org: "owner", repo: "repo", ref: "main", sha: $sha}
  and .meta == {githubCommitRef: "main", githubCommitSha: $sha}
' "$work/deploy-request.json" > /dev/null || fail "stage the production commit without assigning the domain"
grep -qxF 'url=new.example.test' "$GITHUB_OUTPUT" || fail "publish the production candidate URL"
grep -qxF 'id=dpl_new' "$GITHUB_OUTPUT" || fail "publish the production candidate ID"

printf '%s\n' "$preview_ready" > "$work/replies"
run env FAKE_DEPLOY="$deploy" bash "$here/vercel-build.sh" preview
[ "$code" -eq 0 ] || fail "the preview build should succeed"
jq -e --arg sha "$GITHUB_SHA" --arg ref "$GITHUB_HEAD_REF" '
  (has("target") | not) and (has("autoAssignCustomDomains") | not)
  and .gitSource == {type: "github", org: "owner", repo: "repo", ref: $ref, sha: $sha}
  and .meta == {githubCommitRef: $ref, githubCommitSha: $sha}
' "$work/deploy-request.json" > /dev/null || fail "build the proposed merge in the preview environment"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "publish the preview URL"

run env FAKE_DEPLOY_EXIT=28 bash "$here/vercel-build.sh" preview
[ "$code" -eq 28 ] || fail "report the deployment timeout"
[ "$(wc -l < "$work/events")" -eq 1 ] || fail "do not create a second deployment after a lost response"

run env FAKE_DEPLOY_HTTP=403 FAKE_DEPLOY='{"error":{"message":"Forbidden"}}' \
  bash "$here/vercel-build.sh" preview
[ "$code" -ne 0 ] || fail "reject an unsuccessful deployment request"
grep -qF 'Forbidden' "$work/err" || fail "report the API error"
[ "$(wc -l < "$work/events")" -eq 1 ] || fail "skip the lookup after a rejected request"

run env FAKE_DEPLOY='{}' bash "$here/vercel-build.sh" preview
[ "$code" -ne 0 ] && [ "$(wc -l < "$work/events")" -eq 1 ] || fail "reject a build without a URL"

printf '%s\n' '200 {"id":"dpl_new","readyState":"ERROR"}' > "$work/replies"
run env FAKE_DEPLOY="$deploy" bash "$here/vercel-build.sh" production
[ "$code" -ne 0 ] || fail "reject a production build that failed on Vercel"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "omit the ID of an unready build"

printf '%s\n' "${production_ready/STAGED/PROMOTED}" > "$work/replies"
run env FAKE_DEPLOY="$deploy" bash "$here/vercel-build.sh" production
[ "$code" -ne 0 ] || fail "reject a production build that was already promoted"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "omit the ID of an unstaged build"

printf '%s\n' "${preview_ready/abcdef123456/123456abcdef}" > "$work/replies"
run env FAKE_DEPLOY="$deploy" bash "$here/vercel-build.sh" preview
[ "$code" -ne 0 ] || fail "reject a build from a different commit"

printf '%s\n' '401 {"error":{"message":"Unauthorized"}}' > "$work/replies"
run bash "$here/vercel-deployment.sh" "$DEPLOYMENT_URL" 1200
[ "$code" -ne 0 ] || fail "an unauthorized lookup should fail"
[ "$(wc -l < "$work/events")" -eq 1 ] || fail "an unauthorized lookup should not poll"
grep -qF 'Unauthorized' "$work/err" || fail "surface the API error"

printf '%s\n' "$missing" > "$work/replies"
run bash "$here/vercel-deployment.sh" "$DEPLOYMENT_URL"
[ "$code" -ne 0 ] || fail "a missing deployment should fail without a wait budget"
grep -qF 'HTTP 404' "$work/err" || fail "surface the missing deployment status"

printf '%s\n' "$old" "$ready" > "$work/replies"
run bash "$here/vercel-go-live.sh"
[ "$code" -eq 0 ] || fail "wait for the production domain to move"
expected="$(printf '%s\n' \
  'POST https://api.vercel.com/v10/projects/prj_test/promote/dpl_new?teamId=team_test' \
  'GET https://api.vercel.com/v13/deployments/live.example.test?teamId=team_test' \
  'sleep 3' \
  'GET https://api.vercel.com/v13/deployments/live.example.test?teamId=team_test' \
  'sleep 17')"
[ "$(cat "$work/events")" = "$expected" ] || fail "promote, poll the domain, then wait for legacy requests"

printf '%s\n' "$old" "$old" "$ready" > "$work/replies"
run bash "$here/vercel-go-live.sh"
[ "$code" -ne 0 ] || fail "the domain must move within the attempt limit"
[ "$(grep -c '^GET ' "$work/events")" -eq 2 ] || fail "honor the configured attempt limit"
if grep -qxF 'sleep 17' "$work/events"; then fail "the drain must follow a successful domain check"; fi

run env FAKE_PROMOTE_HTTP=403 bash "$here/vercel-go-live.sh"
[ "$code" -ne 0 ] || fail "surface a promotion rejection"
[ "$(wc -l < "$work/events")" -eq 1 ] || fail "skip domain checks after a rejected promotion"

issues='[{"number":9,"title":"Production release failed: abcdef1 followup"},{"number":23,"title":"Production release failed: abcdef1"}]'
run env FAKE_ISSUES="$issues" bash "$here/report-deployment-failure.sh" production
[ "$code" -eq 0 ] || fail "report a cancelled promotion"
grep -q '^issue comment 23 ' "$work/gh.log" || fail "comment on the exact issue even without its label"
if grep -q '^issue create ' "$work/gh.log"; then fail "avoid a duplicate issue"; fi
grep -qF 'was cancelled at step **Go live' "$work/issue.md" || fail "identify the cancelled step"
grep -qF "$DEPLOYMENT_URL ($DEPLOYMENT_ID)" "$work/issue.md" || fail "identify the production candidate"
grep -qF 'maintenance gate stays closed' "$work/issue.md" || fail "explain the gate state"

run env SMOKE=failure bash "$here/report-deployment-failure.sh" preview
[ "$code" -eq 0 ] || fail "open a preview failure issue"
grep -qF 'issue create --title Pull request preview failed: abcdef1 --label ops' "$work/gh.log" || fail "label the preview issue"
grep -qF 'Smoke test' "$work/issue.md" || fail "identify the failed preview step"
grep -qF "https://$DEPLOYMENT_URL" "$work/issue.md" || fail "link the preview"

run env FAKE_LABEL_EXIT=17 bash "$here/report-deployment-failure.sh" preview
[ "$code" -eq 17 ] || fail "surface a label authentication failure"
grep -qF 'Bad credentials' "$work/err" || fail "keep the authentication diagnostic"
if grep -q '^issue create ' "$work/gh.log"; then fail "stop after the label API rejects authentication"; fi

echo "deployment workflows: all tests passed"
