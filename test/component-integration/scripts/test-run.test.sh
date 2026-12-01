#!/usr/bin/env bash
# Exercise the local lock with commands in separate checkouts. FIFOs report
# readiness and contention, and wait reports when a process exits.
set -euo pipefail

wrapper="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd -P)/scripts/test-run.pl"
work="$(mktemp -d)"
work="$(cd "$work" && pwd -P)"
first=
second=
cleanup() {
  for pid in "$first" "$second"; do
    if [[ -n "$pid" ]]; then
      kill -KILL "$pid" 2>/dev/null || true
      wait "$pid" 2>/dev/null || true
    fi
  done
  rm -rf -- "$work"
}
trap cleanup EXIT

fail() {
  printf 'Test run lock: %s\n' "$1" >&2
  exit 1
}

export CI=
export PB_TEST_RUN_LOCK_DIR="$work"
git init --quiet "$work/first checkout"
git init --quiet "$work/second checkout"

contention() {
  local signal="$1" ready message status=0
  mkfifo "$work/input" "$work/ready" "$work/waiting" "$work/done"
  exec 5<>"$work/input" 6<>"$work/ready" 7<>"$work/waiting" 8<>"$work/done"

  (
    cd "$work/first checkout"
    exec perl "$wrapper" test bash -c 'printf "ready\n"; read -r -t 10'
  ) <&5 >&6 &
  first=$!
  read -r -t 5 ready <&6 || fail "the first run never started"
  [[ "$ready" == ready ]] || fail "unexpected output: $ready"

  (
    cd "$work/second checkout"
    exec perl "$wrapper" test:server bash -c 'touch started; printf "done\n"'
  ) >&8 2>&7 &
  second=$!
  read -r -t 5 message <&7 || fail "the second run never explained why it was waiting"
  [[ "$message" == "Waiting for the local test run lock held by test (PID $first, checkout $work/first checkout, started "* ]] ||
    fail "unexpected waiting message: $message"
  [[ "$message" =~ started\ [0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}:[0-9]{2}\ UTC ]] ||
    fail "the waiting message did not include a start time: $message"
  [[ ! -e "$work/second checkout/started" ]] ||
    fail "the second run entered before the first run stopped"

  if [[ "$signal" == KILL ]]; then
    kill -KILL "$first"
    wait "$first" 2>/dev/null || status=$?
    [[ "$status" == 137 ]] || fail "the first run exited with $status after SIGKILL"
  else
    printf '\n' >&5
    wait "$first"
  fi
  first=

  read -r -t 5 ready <&8 || fail "the second run did not start after the first stopped"
  [[ "$ready" == "done" ]] || fail "unexpected output: $ready"
  wait "$second"
  second=
  [[ -f "$work/second checkout/started" ]] || fail "the second run did not execute"
  exec 5>&- 6>&- 7>&- 8>&-
  rm -- "$work/input" "$work/ready" "$work/waiting" "$work/done" "$work/second checkout/started"
}

contention normal
contention KILL

# Run a nested lane under a different lock from any enclosing mise test task.
mkfifo "$work/nested"
exec 8<>"$work/nested"
(
  cd "$work/first checkout"
  exec perl "$wrapper" test perl "$wrapper" test:server printf 'nested lane\n'
) >&8 &
first=$!
read -r -t 5 line <&8 || fail "the nested lane did not execute"
[[ "$line" == "nested lane" ]] || fail "unexpected output: $line"
wait "$first"
first=
exec 8>&-
printf 'Local test run lock passed\n'
