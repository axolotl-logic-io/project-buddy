#!/usr/bin/env bash
# Check that tasks receive their arguments and return their exit status.
set -euo pipefail

wrapper="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/../../.." && pwd -P)/scripts/keep-awake.pl"

check_command() {
  local ci="$1" output status=0
  output="$(CI="$ci" perl "$wrapper" test:example bash -c 'printf "%s\n" "$@"; exit 23' _ 'two words' '--flag')" ||
    status=$?
  if [[ "$status" != 23 || "$output" != $'two words\n--flag' ]]; then
    printf 'Unexpected task result with CI=%q (exit %s): %s\n' "$ci" "$status" "$output" >&2
    exit 1
  fi
}

check_command true
check_command ""
printf 'Keep-awake command tests passed\n'
