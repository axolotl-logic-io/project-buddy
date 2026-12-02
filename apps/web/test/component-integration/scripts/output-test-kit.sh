#!/usr/bin/env bash

die() { echo "FAIL: $*" >&2; exit 1; }
contains() { grep -Fq -- "$2" "$1" || die "$1 must contain: $2"; }
not_contains() { if grep -Fq -- "$2" "$1"; then die "$1 must not contain: $2"; fi; }

# The block starts at a header matching the regex and ends at the first
# unindented line. Each expected line must appear in full within that block.
block_contains_lines() {
  local output="$1" header="$2" block expected
  shift 2
  block="$(awk -v header="$header" '
    in_block && /^[[:blank:]]/ { print; next }
    in_block { exit }
    $0 ~ header { in_block = 1 }
  ' "$output")"
  for expected in "$@"; do
    grep -Fxq -- "$expected" <<< "$block" ||
      die "$output block matching $header must contain: $expected"
  done
}
