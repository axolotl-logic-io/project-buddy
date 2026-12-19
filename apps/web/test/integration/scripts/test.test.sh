#!/usr/bin/env bash
# The test run (scripts/test.sh) against a fake mise: which tasks it runs,
# how it reports them, and the rerun commands it collects. The fake fails the
# tasks named in FAIL_TASKS; a failing test:ui-integration prints a RERUN line, as
# the Vitest failure reporter does, and test:built-site prints TIME lines, as its
# web server and Playwright reporter do.
set -euo pipefail
here="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
# shellcheck source=output-test-kit.sh
source "$here/output-test-kit.sh"
script="$(cd -- "$here/../../../scripts" && pwd)/test.sh"
work="$(mktemp -d "${TMPDIR:-/tmp}/pb-test-run.XXXXXX")"
trap 'rm -rf -- "$work"' EXIT
mkdir -p "$work/bin"
cat > "$work/bin/mise" <<'FAKE'
#!/usr/bin/env bash
printf '%s\n' "$*" >> "$CALLS"
task="${3#//apps/web:}"
printf '%s %s\n' "$task" "${PB_USE_CASE_LANE-}" >> "$LANES"
echo "output of $task"
if [[ "$task" == test:server ]]; then
  echo 'TIME: 7 server tests ran in 8.0s'
fi
if [[ "$task" == test:built-site ]]; then
  echo '[WebServer] TIME: built the site in 40s'
  echo 'TIME: 9 tests ran in 50.0s'
fi
for failing in $FAIL_TASKS; do
  if [[ "$task" == "$failing" ]]; then
    if [[ "$task" == test:ui-integration ]]; then
      echo 'RERUN: mise run //apps/web:test:ui-integration --project ui-integration test/a.browser.test.tsx'
    fi
    exit 1
  fi
done
FAKE
chmod +x "$work/bin/mise"
export PATH="$work/bin:$PATH" CALLS="$work/calls" LANES="$work/lanes"

test_run() {
  : > "$CALLS"
  : > "$LANES"
  FAIL_TASKS="$1" bash "$script" > "$work/output" 2>&1
}

# Every stage runs once, as the task of its name, without its dependencies:
# the run installs the browsers itself, once.
test_run '' || die 'A run with no failures must pass'
for task in test:scripts test:repository test:server \
  browsers:install test:ui-integration test:playwright-helpers test:built-site; do
  contains "$CALLS" "run --skip-deps //apps/web:$task"
  contains "$work/output" "PASS $task"
done
for lane in repository server; do
  contains "$LANES" "test:$lane $lane"
done
contains "$LANES" "test:ui-integration browser"
contains "$LANES" "test:built-site system"
not_contains "$CALLS" '//apps/web:test:system-integration'
[[ "$(wc -l < "$CALLS")" -eq 7 ]] || die 'Each stage must run exactly once'
# The concurrent lanes report in a fixed order, with each stage's timings
# under its result, including the timings from the web server.
reports="$(sed -nE 's/^PASS ([^ ]+) \([0-9]+s\)$/\1/p' "$work/output")"
[[ "$reports" == $'test:scripts\ntest:repository\ntest:server\nbrowsers:install\ntest:ui-integration\ntest:playwright-helpers\ntest:built-site' ]] ||
  die "Unexpected stage reports: $reports"
block_contains_lines "$work/output" '^PASS test:server [(]' '  7 server tests ran in 8.0s'
block_contains_lines "$work/output" '^PASS test:built-site [(]' \
  '  built the site in 40s' '  9 tests ran in 50.0s'
not_contains "$work/output" 'TIME:'
not_contains "$work/output" 'output of'
not_contains "$work/output" 'Rerun'

# A failed stage prints its output and rerun command; the other stages run
# to completion. A reporter's RERUN line replaces the task's own.
if test_run 'test:server test:ui-integration'; then die 'A failed stage must fail the run'; fi
contains "$work/output" 'FAIL test:server'
block_contains_lines "$work/output" '^FAIL test:server [(]' '  7 server tests ran in 8.0s'
contains "$work/output" 'FAIL test:ui-integration'
contains "$work/output" 'PASS test:built-site'
contains "$work/output" 'PASS test:repository'
contains "$work/output" 'output of test:server'
not_contains "$work/output" 'output of test:built-site'
contains "$work/output" 'mise run //apps/web:test:server'
contains "$work/output" 'mise run //apps/web:test:ui-integration --project ui-integration test/a.browser.test.tsx'
not_contains "$work/output" 'RERUN:'
[[ "$(grep -c '^mise run //apps/web:test:ui-integration' "$work/output")" -eq 1 ]] ||
  die 'A reporter rerun line must replace the task rerun'

# A failed browser install blocks the browser and system tests.
if test_run 'browsers:install'; then die 'A failed install must fail the run'; fi
contains "$work/output" 'FAIL browsers:install'
contains "$work/output" 'BLOCKED test:ui-integration, test:playwright-helpers, and test:built-site'
not_contains "$CALLS" '//apps/web:test:ui-integration'
not_contains "$CALLS" '//apps/web:test:playwright-helpers'
not_contains "$CALLS" '//apps/web:test:built-site'
contains "$work/output" 'PASS test:server'

echo 'PASS: the test run'
