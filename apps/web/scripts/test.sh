#!/usr/bin/env bash
# `mise run //apps/web:test`: every test of the site. Each stage is one of the
# site's test tasks, so its rerun command is its own task. The stages run in
# three parallel lanes: the repository and script tests, the server tests,
# and the browser install followed by UI integration, Playwright helpers, and built-site tests. Every stage
# runs to completion. The stage reports, failed stages' output and rerun
# commands are printed after the lanes finish.
set -uo pipefail

logs="$(mktemp -d)" || exit 1
trap 'rm -rf -- "$logs"' EXIT
started_all="$SECONDS"

# Writes the stage's result and wall time to its lane's report, followed by
# any timing lines, such as the system stage's build and test times.
report() {
  local result="$1" task="$2" started="$3" log="$4" times
  times="$(sed -n -e 's/^TIME: /  /p' -e 's/^.*\[WebServer\] TIME: /  /p' "$log")"
  if [[ -n "$times" ]]; then times=$'\n'"$times"; fi
  printf '%s %s (%ss)%s\n' "$result" "$task" "$((SECONDS - started))" "$times"
}

# Runs a task and records its status. A failed stage keeps its output
# and the rerun commands its reporter printed, or else the task itself.
stage() {
  local task="$1" started="$SECONDS" status
  shift
  local key="${task//:/-}"
  # The reporters check primary use cases when a whole gated lane runs.
  local evidence_lane="${task#test:}"
  case "$task" in
    test:ui-integration) evidence_lane=browser ;;
    test:built-site) evidence_lane=system ;;
  esac
  PB_USE_CASE_LANE="$evidence_lane" mise run --skip-deps "//apps/web:$task" "$@" > "$logs/$key.log" 2>&1
  status=$?
  if (( status == 0 )); then
    report PASS "$task" "$started" "$logs/$key.log"
    return 0
  fi
  report FAIL "$task" "$started" "$logs/$key.log"
  {
    printf '\n%s\n' "$task"
    sed -e '/^RERUN: /d' -e '/\[WebServer\] RERUN: /d' "$logs/$key.log"
  } > "$logs/$key.failure"
  sed -n -e 's/^RERUN: //p' -e 's/^.*\[WebServer\] RERUN: //p' "$logs/$key.log" |
    sort -u > "$logs/$key.rerun"
  if [[ ! -s "$logs/$key.rerun" ]]; then
    printf 'mise run //apps/web:%s\n' "$task" > "$logs/$key.rerun"
  fi
  return "$status"
}

repository() {
  local result=0
  stage test:scripts || result=1
  stage test:repository || result=1
  return "$result"
}

browser_suites() {
  local result=0
  if ! stage browsers:install; then
    printf 'BLOCKED test:ui-integration, test:playwright-helpers, and test:built-site (browser installation failed)\n'
    return 1
  fi
  # The Playwright build and browsers compete with Vitest's browsers for
  # rendering time. Give each browser suite its own turn on the same runner.
  stage test:ui-integration || result=1
  stage test:playwright-helpers || result=1
  stage test:built-site || result=1
  return "$result"
}

result=0
repository > "$logs/repository.report" &
repository_pid=$!
stage test:server > "$logs/server.report" &
server_pid=$!
browser_suites > "$logs/browser-suites.report" &
browser_suites_pid=$!
wait "$repository_pid" || result=1
wait "$server_pid" || result=1
wait "$browser_suites_pid" || result=1

cat "$logs/repository.report" "$logs/server.report" "$logs/browser-suites.report"

shopt -s nullglob
failures=("$logs/"*.failure)
if (( ${#failures[@]} > 0 )); then cat "${failures[@]}"; fi
reruns=("$logs/"*.rerun)
if (( ${#reruns[@]} > 0 )); then
  printf '\nRerun\n'
  sort -u "${reruns[@]}"
fi
printf 'Test run finished in %ss\n' "$((SECONDS - started_all))"
exit "$result"
