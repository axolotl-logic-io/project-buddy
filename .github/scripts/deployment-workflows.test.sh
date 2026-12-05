#!/usr/bin/env bash
# Run the deployment scripts with stand-ins for Vercel and GitHub on PATH.
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
mkdir "$work/bin"

cat > "$work/bin/vercel" <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
printf '%s\n' "$@" > "$FAKE_DIR/vercel.log"
echo deploy >> "$FAKE_DIR/deploys"
case "${FAKE_DEPLOY_FAILURE:-}" in
  transient)
    if [ "$(wc -l < "$FAKE_DIR/deploys")" -eq 1 ]; then
      echo "Error: fetch failed" >&2
      exit 9
    fi
    ;;
  network)
    echo "Error: Reached the max retries per request limit (20)" >&2
    exit 9
    ;;
esac
printf '%s\n' "$FAKE_DEPLOY"
exit "${FAKE_DEPLOY_EXIT:-0}"
FAKE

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
    --connect-timeout) connect_timeout="$2"; shift ;;
    --max-time) max_time="$2"; shift ;;
  esac
  shift
done
printf '%s\n' "$method $1" >> "$FAKE_DIR/events"
case "$method $1" in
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
  rm -f "$GITHUB_OUTPUT" "$work/events" "$work/gh.log" "$work/issue.md" "$work/deploys"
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
printf '%s\n' "$missing" '200 {"readyState":"BUILDING"}' "$ready" > "$work/replies"
run env FAKE_DEPLOY='{"deployment":{"url":"https://new.example.test"}}' \
  bash "$here/vercel-build.sh" production
[ "$code" -eq 0 ] || fail "the production build should wait through a brief 404"
grep -qxF -- '--prod' "$work/vercel.log" || fail "deploy to the production environment"
grep -qxF -- '--skip-domain' "$work/vercel.log" || fail "leave the production domain in place"
grep -qxF 'githubCommitRef=main' "$work/vercel.log" || fail "tag the build with main"
grep -qxF "githubCommitSha=$GITHUB_SHA" "$work/vercel.log" || fail "tag the build with its commit"
grep -qxF 'url=new.example.test' "$GITHUB_OUTPUT" || fail "publish the production candidate URL"
grep -qxF 'id=dpl_new' "$GITHUB_OUTPUT" || fail "publish the production candidate ID"

printf '%s\n' "$ready" > "$work/replies"
preview_deploy='{"url":"new.example.test"}'
run env FAKE_DEPLOY="$preview_deploy" bash "$here/vercel-build.sh" preview
[ "$code" -eq 0 ] || fail "the preview build should succeed"
if grep -qxF -- '--prod' "$work/vercel.log"; then fail "preview must use the preview environment"; fi
grep -qxF 'githubCommitRef=feature/test-preview' "$work/vercel.log" || fail "tag the preview with the pull request head branch"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "publish the preview URL"

run env FAKE_DEPLOY="$preview_deploy" FAKE_DEPLOY_FAILURE=transient bash "$here/vercel-build.sh" preview
[ "$code" -eq 0 ] || fail "recover from one deploy network failure"
[ "$(wc -l < "$work/deploys")" -eq 2 ] || fail "deploy twice after one network failure"
grep -qF 'Retrying once.' "$work/out" || fail "log the deploy retry"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "publish the retry candidate"

run env FAKE_DEPLOY="$preview_deploy" FAKE_DEPLOY_FAILURE=network bash "$here/vercel-build.sh" production
[ "$code" -eq 9 ] || fail "keep the second network failure status"
[ "$(wc -l < "$work/deploys")" -eq 2 ] || fail "stop after one deploy retry"

run env FAKE_DEPLOY="$preview_deploy" FAKE_DEPLOY_EXIT=9 bash "$here/vercel-build.sh" preview
[ "$code" -eq 9 ] || fail "keep the CLI failure status"
[ "$(wc -l < "$work/deploys")" -eq 1 ] || fail "do not retry a failed deployment with a URL"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "publish the URL of a failed deploy"
[ ! -e "$work/events" ] || fail "skip the deployment lookup when the CLI fails"

run env FAKE_DEPLOY='{}' bash "$here/vercel-build.sh" preview
[ "$code" -ne 0 ] && [ ! -e "$work/events" ] || fail "reject a build without a URL"

printf '%s\n' '200 {"id":"dpl_new","readyState":"ERROR"}' > "$work/replies"
run env FAKE_DEPLOY="$preview_deploy" bash "$here/vercel-build.sh" production
[ "$code" -ne 0 ] || fail "reject a production build that failed on Vercel"
[ "$(cat "$GITHUB_OUTPUT")" = 'url=new.example.test' ] || fail "omit the ID of an unready build"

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
