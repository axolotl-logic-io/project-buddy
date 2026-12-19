#!/usr/bin/env bash
set -euo pipefail

here="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
cd "$work"
work="$(pwd -P)"
mkdir -p bin node_modules/.bin apps/web/test/system apps/web/test/acceptance "apps/web/test/integration/components/[questId]"
mkdir -p temporary apps/web/scripts/test-env
cp "$here/../../apps/web/scripts/test-env/rerun-command.mts" apps/web/scripts/test-env/
export PATH="$work/bin:$PATH" FIXTURES="$work" RUNNER_TEMP="$work/temporary"
export GITHUB_OUTPUT="$work/outputs" GITHUB_REF_NAME=main GITHUB_SHA=abcdef
export GITHUB_SERVER_URL=https://github.example GITHUB_REPOSITORY=owner/repo GITHUB_RUN_ID=123

cat > bin/mise <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
case "$*" in
  *audit:dependencies*)
    cat "$FIXTURES/audit.json"
    exit "$AUDIT_STATUS"
    ;;
  *test:ui-integration*|*test:system*|*test:acceptance*|*test:playwright-helpers*)
    printf '%s\n' "$@" > "$FIXTURES/stress-args"
    printf 'run\n' >> "$FIXTURES/stress-runs"
    for arg in "$@"; do
      case "$arg" in
        --outputFile.json=*) printf '{}' > "${arg#*=}" ;;
      esac
    done
    [ "$(wc -l < "$FIXTURES/stress-runs")" -ne 1 ]
    ;;
  *) exit 90 ;;
esac
FAKE

cat > bin/gh <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
case "$1 $2" in
  'issue list') printf '%s\n' "$ISSUES" ;;
  'issue create'|'issue edit')
    printf '%s\n' "$*" > "$FIXTURES/issue-command"
    while [ "$1" != --body-file ]; do shift; done
    cp "$2" "$FIXTURES/issue-body"
    ;;
  *) exit 91 ;;
esac
FAKE

cat > bin/nproc <<'FAKE'
#!/usr/bin/env bash
echo 1
FAKE

cat > bin/timeout <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
# Advance virtual time in the downloader so this test never waits on a clock.
case "$2" in
  *s) export INSTALL_BUDGET_SECONDS="${2%s}" ;;
  *m) export INSTALL_BUDGET_SECONDS=$((${2%m} * 60)) ;;
  *) exit 93 ;;
esac
shift 3 # Skip the timeout arguments and Node to run the shell fixture.
exec "$@"
FAKE

cat > bin/sudo <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
case "$1" in
  tee) cat > "$FIXTURES/apt.conf" ;;
  timeout) exec "$@" ;;
  apt-get) printf '%s\n' "$@" > "$FIXTURES/apt-args" ;;
  rm)
    if [[ "$*" == *'-rf -- '* ]]; then rm -rf -- "${*: -1}"; fi
    ;;
  *) exit 92 ;;
esac
FAKE

cat > node_modules/.bin/playwright <<'FAKE'
#!/usr/bin/env bash
set -euo pipefail
[ "$*" = 'install-deps chromium webkit firefox' ]
echo install >> "$FIXTURES/apt-attempts"
if [[ "${FAIL_APT_INSTALL:-}" == 1 ]]; then exit 100; fi
elapsed=0
for ((package = 1; package <= 120; package++)); do
  elapsed=$((elapsed + 10))
  if ((elapsed >= INSTALL_BUDGET_SECONDS)); then exit 124; fi
  echo "Get:$package"
done
archives="$(sed -n 's/^Dir::Cache::archives "\(.*\)";$/\1/p' "$FIXTURES/apt.conf")"
printf 'package archive' > "$archives/browser-package.deb"
FAKE

chmod +x bin/* node_modules/.bin/playwright

fail() {
  echo "FAIL: $*" >&2
  exit 1
}

echo '{"error":{"code":"E503"}}' > audit.json
if AUDIT_STATUS=1 bash "$here/dependency-audit.sh" scan 2> registry.log; then
  fail "a registry error must fail the audit step"
fi
[ ! -e "$GITHUB_OUTPUT" ] || fail "a registry error must not open an issue"
grep -qF "did not return an advisory report" registry.log || fail "explain the registry failure"

echo '{"auditReportVersion":2,"vulnerabilities":{},"metadata":{"vulnerabilities":{"total":0}}}' > audit.json
AUDIT_STATUS=0 bash "$here/dependency-audit.sh" scan
[ ! -e "$GITHUB_OUTPUT" ] || fail "a clean lockfile must not open an issue"

echo '{"auditReportVersion":2,"vulnerabilities":{"a":{}},"metadata":{"vulnerabilities":{"total":1}}}' > audit.json
AUDIT_STATUS=1 bash "$here/dependency-audit.sh" scan
grep -qxF 'findings=true' "$GITHUB_OUTPUT" || fail "findings must reach the issue step"
ISSUES='[]' bash "$here/dependency-audit.sh" report
grep -q '^issue create ' issue-command || fail "a new finding should open an issue"
grep -qF '/owner/repo/actions/runs/123' issue-body || fail "the issue should link to the audit"
ISSUES='[{"number":9,"title":"npm audit found vulnerable dependencies elsewhere"},{"number":12,"title":"npm audit found vulnerable dependencies"}]' \
  bash "$here/dependency-audit.sh" report
grep -q '^issue edit 12 ' issue-command || fail "update the exact open issue"

bash "$here/playwright-system-packages.sh" > cold.log || fail "let a progressing 20-minute install finish"
grep -qxF 'Get:120' cold.log || fail "fetch the last package"
[ "$(wc -l < apt-attempts)" -eq 1 ] || fail "finish the slow install on the first attempt"
grep -qxF 'Acquire::http::Timeout "20";' apt.conf || fail "bound idle HTTP connections"
grep -qxF 'Acquire::https::Timeout "20";' apt.conf || fail "bound idle HTTPS connections"
grep -qE '^Acquire::Retries "[1-9][0-9]*";$' apt.conf || fail "let apt retry failed downloads"
bash "$here/playwright-system-packages.sh" > warm.log
[ "$(wc -l < apt-attempts)" -eq 1 ] || fail "a hit should never run install-deps"
grep -qxF 'Dir::Etc::sourcelist=/dev/null' apt-args || fail "disable the remote package list"
grep -qxF 'Dir::Etc::sourceparts=-' apt-args || fail "disable remote package sources"
grep -qxF "$RUNNER_TEMP/playwright-debs/browser-package.deb" apt-args || fail "install the cached archive"
grep -qF 'Installed Playwright system packages from cache (1 archives).' warm.log || fail "log the offline install"

mkdir failed-install
if FAIL_APT_INSTALL=1 RUNNER_TEMP="$work/failed-install" bash "$here/playwright-system-packages.sh"; then
  fail "report an apt failure after it exhausts its own retries"
fi
[ "$(wc -l < apt-attempts)" -eq 2 ] || fail "do not restart the entire install after apt fails"
[ ! -e "$work/failed-install/playwright-debs/complete" ] || fail "never cache a failed install"

browser_file='test/integration/components/[questId]/example.browser.test.tsx'
story_file=stories/shared-ui/example.stories.tsx
mkdir -p apps/web/stories/shared-ui apps/web/test/integration/stable apps/web/test/system-integration
helper_file=test/integration/stable/example.spec.ts
live_file=test/system-integration/example.spec.ts
touch "apps/web/$browser_file" "apps/web/$story_file" apps/web/test/system/example.spec.ts apps/web/test/acceptance/example.spec.ts "apps/web/$helper_file" "apps/web/$live_file"
if TEST_FILE="$browser_file" BROWSER=webkit REPETITIONS=3 bash "$here/browser-stress.sh"; then
  fail "a failure must fail the stress run after completing every iteration"
fi
[ "$(wc -l < stress-runs)" -eq 3 ] || fail "the stress run did not execute all three iterations"
for run in 1 2 3; do
  [ -f "$RUNNER_TEMP/browser-stress/run-$run/timings.json" ] || fail "keep iteration $run timings"
done
grep -qxF 'ui-integration* (webkit)' stress-args || fail "select only WebKit"
grep -qxF "$work/apps/web/$browser_file" stress-args || fail "select the named browser test"
TEST_FILE="$story_file" BROWSER=chromium REPETITIONS=1 bash "$here/browser-stress.sh"
grep -qxF "$work/apps/web/$story_file" stress-args || fail "select the named story"
TEST_FILE=test/system/example.spec.ts BROWSER=chromium REPETITIONS=5 bash "$here/browser-stress.sh"
grep -qxF -- '--project=chromium' stress-args || fail "select Chromium for the system stress test"
grep -qxF -- '--repeat-each=5' stress-args || fail "repeat the system cases five times"
TEST_FILE=test/system/example.spec.ts BROWSER=firefox REPETITIONS=2 bash "$here/browser-stress.sh"
grep -qxF -- '--project=firefox' stress-args || fail "select Firefox for the system stress test"
TEST_FILE=test/acceptance/example.spec.ts BROWSER=webkit REPETITIONS=2 bash "$here/browser-stress.sh"
grep -qxF -- '//apps/web:test:acceptance' stress-args || fail "run an acceptance spec through its own suite"
TEST_FILE="$helper_file" BROWSER=webkit REPETITIONS=2 bash "$here/browser-stress.sh"
grep -qxF -- '//apps/web:test:playwright-helpers' stress-args || fail "run a Playwright helper through its own suite"
if TEST_FILE="$live_file" BROWSER=chromium REPETITIONS=2 bash "$here/browser-stress.sh"; then
  fail "keep real-service tests out of browser stress"
fi
if TEST_FILE=test/system/example.spec.ts BROWSER=edge REPETITIONS=2 bash "$here/browser-stress.sh"; then
  fail "reject a browser the suites don't run"
fi
if TEST_FILE=../example.spec.ts BROWSER=webkit REPETITIONS=3 bash "$here/browser-stress.sh"; then
  fail "reject a file outside the site's test tree"
fi

echo "CI resilience scripts: all tests passed"
