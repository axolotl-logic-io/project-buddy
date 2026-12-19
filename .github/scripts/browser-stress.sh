#!/usr/bin/env bash
set -euo pipefail
cd -P apps/web

file="${TEST_FILE:?}"
repetitions="${REPETITIONS:?}"
browser="${BROWSER:?}"
results="${RUNNER_TEMP:?}/browser-stress"

if [[ ! "$repetitions" =~ ^([1-9]|[1-4][0-9]|50)$ ]]; then
  echo "Repetitions must be an integer from 1 to 50." >&2
  exit 2
fi
if [[ "$browser" != webkit && "$browser" != chromium && "$browser" != firefox ]]; then
  echo "Choose WebKit, Chromium or Firefox." >&2
  exit 2
fi
if [[ ( "$file" != test/* && "$file" != stories/* ) || ! -f "$file" || "$(realpath -- "$file")" != "$PWD/$file" ]]; then
  echo "Give a test file path relative to apps/web, starting with test/ or stories/." >&2
  exit 2
fi

case "$file" in
  stories/*.stories.tsx|test/integration/*.browser.test.tsx) suite=ui-integration ;;
  test/system/*.spec.ts) suite=system ;;
  test/acceptance/*.spec.ts) suite=acceptance ;;
  test/integration/stable/*.spec.ts) suite=playwright-helpers ;;
  *) echo "Choose a UI integration, Playwright helper, system, or acceptance test file." >&2; exit 2 ;;
esac

mkdir -p "$results"
workers="$(nproc)"
load_pids=()
trap 'if (( ${#load_pids[@]} )); then kill "${load_pids[@]}" 2>/dev/null || true; wait || true; fi' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
for ((worker=0; worker<workers; worker++)); do
  yes >/dev/null &
  load_pids+=("$!")
done
echo "Running $file $repetitions times in $browser with $workers CPU load workers."

status=0
if [[ "$suite" != ui-integration ]]; then
  # Playwright treats file arguments as regular expressions. Match exactly
  # the selected file, including paths containing brackets.
  pattern="$(node --input-type=module -e 'import { literalPattern } from "./scripts/test-env/rerun-command.mts"; console.log("/" + literalPattern(process.argv[1]) + "$")' "$file")"
  PB_PLAYWRIGHT_ALL_WEBKIT_TESTS=1 mise run --skip-deps "//apps/web:test:$suite" -- \
    "--project=$browser" --workers=1 "--repeat-each=$repetitions" "$pattern" 2>&1 |
    tee "$results/run.log" || status=$?
else
  failed=0
  for ((run=1; run<=repetitions; run++)); do
    folder="$results/run-$run"
    mkdir -p "$folder"
    if ! mise run --skip-deps //apps/web:test:ui-integration -- \
      --project "ui-integration* ($browser)" --reporter=json \
      --outputFile.json="$folder/timings.json" "$PWD/$file" 2>&1 | tee "$folder/run.log"; then
      failed=$((failed + 1))
    fi
    if [[ -d .vitest/attachments ]]; then
      mv .vitest/attachments "$folder/attachments"
    fi
  done
  echo "$failed of $repetitions runs failed."
  if (( failed )); then
    status=1
  fi
fi
exit "$status"
