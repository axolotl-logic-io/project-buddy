#!/usr/bin/env bash
# Playwright's web server (playwright.config.ts): empties and migrates the
# system test database while it builds the site, then serves the site
# (serve-system.ts) with the environment Playwright gives it, on the port it
# prints. Each setup failure names its rerun command before Playwright has
# test cases to report.
set -uo pipefail
case "${PB_PLAYWRIGHT_SUITE:-}" in
  acceptance|built-site|system|system-integration) task="test:$PB_PLAYWRIGHT_SUITE" ;;
  *) task=test:system ;;
esac

run() {
  local phase="$1" status
  shift
  "$@" && return 0
  status=$?
  printf 'System test server: %s failed (exit %s).\nRERUN: mise run //apps/web:%s\n' "$phase" "$status" "$task" >&2
  exit "$status"
}

# This worktree's Git directory stays in place across builds and test cleanup.
# Keep the descriptor open through reset, build and exec so the kernel releases
# the lock only after the processes using these resources have stopped.
git_dir="$(git rev-parse --absolute-git-dir)" || exit 1
exec 9>>"$git_dir/project-buddy-system.lock" || exit 1
run "acquiring the checkout lock" perl -MFcntl=:flock -MErrno=EWOULDBLOCK - <<'PERL'
  open(my $lock, ">&=9") or die "Cannot open the system test lock: $!\n";
  if (!flock($lock, LOCK_EX | LOCK_NB)) {
    die "Cannot acquire the system test lock: $!\n" if $! != EWOULDBLOCK;
    print STDERR "A system test or Lighthouse run is already running in this checkout. Retry after it stops.\n";
    exit 1;
  }
PERL

# The build reads no database (src/db/client.ts connects on first use), so
# the reset runs beside it, holding the lock's descriptor too. A failure
# before the site starts exits only once the reset has stopped.
node scripts/db/reset.ts system &
reset=$!
trap 'wait "$reset"' EXIT

# Only a Lighthouse build of the clean, current checkout can be reused. A
# normal system run rebuilds and clears the recorded commit.
stamp=.next/lighthouse-commit
if [[ "${1:-}" == --lighthouse ]]; then
  commit="$(git rev-parse HEAD)" || exit 1
  clean="$(git status --porcelain)" || exit 1
fi
if [[ "${1:-}" == --lighthouse && -z "$clean" && -s .next/BUILD_ID &&
      -f "$stamp" && "$(cat "$stamp")" == "$commit" ]]; then
  printf 'Using the Lighthouse build of %s\n' "$commit" >&2
else
  rm -f -- "$stamp" || exit 1
  started="$SECONDS"
  # next.config.ts says what this build leaves out and which job checks it.
  run "building the site" env BUDDY_SYSTEM_TEST_BUILD=1 next build
  # On stderr, which Playwright's list reporter and, on CI,
  # playwright-server-output.ts print (scripts/test.sh prints TIME lines).
  printf 'TIME: built the site in %ss\n' "$((SECONDS - started))" >&2
  if [[ "${1:-}" == --lighthouse && -z "$clean" &&
        "$(git rev-parse HEAD)" == "$commit" && -z "$(git status --porcelain)" ]]; then
    printf '%s\n' "$commit" > "$stamp" || exit 1
  fi
fi
trap - EXIT
run "resetting the test database" wait "$reset"
NODE_ENV=production exec node scripts/test-env/serve-system.ts
