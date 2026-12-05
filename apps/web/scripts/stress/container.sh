#!/usr/bin/env bash
# The stress harness's steps inside its runner container (scripts/stress.ts),
# which stands in for a CI runner: the Playwright image, Node 24 through
# mise, and copies of the repository at one commit under /work.
#
#   container.sh start                (as root) start the runner's Docker
#   container.sh prepare SHA COPIES   clone SHA, install it as CI does, make
#                                     COPIES checkouts of it, and start the
#                                     test database server if $STRESS_LANE
#                                     needs it
#   container.sh run COPY RUN_DIR     run $STRESS_LANE once in checkout COPY,
#                                     writing its log, reports and evidence
#                                     to RUN_DIR
#
# The host mounts the repository's git directory at /source (read-only),
# this folder at /stress, a work volume at /work and the session's output
# folder at /out.
set -uo pipefail

# The mise release the harness installs, as jdx/mise-action does on CI.
MISE_VERSION="2026.11.12"
WORK=/work
BASE="$WORK/base"

export MISE_TRUSTED_CONFIG_PATHS="$WORK"
export MISE_YES=1
export PATH="$HOME/.local/bin:$HOME/.local/share/mise/shims:$PATH"
# GitHub Actions sets CI, which playwright.config.ts and the site read.
export CI=true

die() {
  printf 'stress: %s\n' "$*" >&2
  exit 1
}

# Starts a Docker daemon inside the runner, as a runner has one. Its
# containers, such as the test database server, live in the runner's
# control group, so they share its CPUs and memory as on a runner. Control
# group v2 lets a group with child groups hold no processes, so the
# runner's own move to a child group first, as Docker's dind image does.
start() {
  if [[ -f /sys/fs/cgroup/cgroup.controllers ]]; then
    mkdir -p /sys/fs/cgroup/init
    xargs -rn1 < /sys/fs/cgroup/cgroup.procs > /sys/fs/cgroup/init/cgroup.procs || true
    sed -e 's/ / +/g' -e 's/^/+/' < /sys/fs/cgroup/cgroup.controllers \
      > /sys/fs/cgroup/cgroup.subtree_control
  fi
  dockerd > /var/log/dockerd.log 2>&1 &
  local attempt
  for ((attempt = 0; attempt < 60; attempt++)); do
    if docker info > /dev/null 2>&1; then return 0; fi
    sleep 1
  done
  cat /var/log/dockerd.log >&2
  die "the runner's Docker didn't start"
}

install_mise() {
  if [[ "$(mise --version 2>/dev/null)" == "$MISE_VERSION"* ]]; then
    return 0
  fi
  local arch
  case "$(uname -m)" in
    aarch64 | arm64) arch=arm64 ;;
    x86_64) arch=x64 ;;
    *) die "no mise build for $(uname -m)" ;;
  esac
  mkdir -p "$HOME/.local/bin"
  curl --fail --silent --show-error --location --retry 3 \
    --output "$HOME/.local/bin/mise" \
    "https://github.com/jdx/mise/releases/download/v$MISE_VERSION/mise-v$MISE_VERSION-linux-$arch" ||
    die "mise download failed"
  chmod +x "$HOME/.local/bin/mise"
}

# Hard-links the base checkout's installed dependencies into a copy, so each
# copy runs on the same install without another npm ci.
link_dependencies() {
  local copy="$1" folder
  while IFS= read -r -d '' folder; do
    mkdir -p "$copy/$(dirname "$folder")"
    cp -al "$BASE/$folder" "$copy/$folder"
  done < <(cd "$BASE" && find . -name node_modules -type d -prune -print0)
}

prepare() {
  local sha="$1" copies="$2" copy
  git config --global safe.directory '*'
  git config --global advice.detachedHead false
  install_mise
  if [[ ! -d "$BASE/.git" ]]; then
    # Objects stay in the mounted repository; the clone only refers to them.
    git clone --quiet --shared --no-checkout /source "$BASE" || die "git clone failed"
  fi
  git -C "$BASE" checkout --quiet --detach "$sha" || die "no commit $sha"
  cd "$BASE" || die "no $BASE"
  mise install || die "mise install failed"
  # CI's order: npm ci, then the browser install from apps/web.
  mise exec -- npm ci --no-audit --no-fund || die "npm ci failed"
  (cd apps/web && mise exec -- npx playwright install chromium webkit firefox) ||
    die "the Playwright browser install failed"
  for ((copy = 1; copy <= copies; copy++)); do
    if [[ ! -d "$WORK/copy-$copy" ]]; then
      git -C "$BASE" worktree add --quiet --detach "$WORK/copy-$copy" "$sha" ||
        die "git worktree add failed"
      link_dependencies "$WORK/copy-$copy"
    fi
  done
  # CI's step for these lanes. The copies share the server, each with
  # databases of its own (scripts/db/database-names.ts).
  case "$STRESS_LANE" in
    server | system | acceptance | built-site | migration-upgrade)
      (cd apps/web && docker compose --file compose.test-db.yml up --detach --wait) ||
        die "the test database server didn't start"
      ;;
  esac
}

# Removes what a previous run left that CI's fresh checkout wouldn't have:
# Vite's dependency and result caches (Vitest orders files by the latter),
# Next's build, Playwright's output, outboxes and Vitest's attachments
# (failure screenshots).
clean_copy() {
  local copy="$1"
  find "$copy" -path '*/node_modules/.vite*' -prune -exec rm -rf {} +
  rm -rf "$copy/apps/web/.next" "$copy/apps/web/playwright-runs" \
    "$copy/apps/web/test-email-outbox" "$copy/apps/web/.vitest"
}

# Moves a run's evidence out of the checkout: Vitest's attachments, such as
# .vitest/attachments/failure-screenshots/FILE/TEST.png, and Playwright's
# results (traces, screenshots) and report.
collect_evidence() {
  local copy="$1" run_dir="$2"
  mkdir -p "$run_dir/evidence"
  if [[ -d "$copy/apps/web/.vitest" ]]; then
    mv "$copy/apps/web/.vitest" "$run_dir/evidence/vitest"
  fi
  if [[ -d "$copy/apps/web/playwright-runs" ]]; then
    mv "$copy/apps/web/playwright-runs" "$run_dir/evidence/playwright-runs"
  fi
}

# Runs one step of a lane, appending its output to the run's log and a line
# with its result to steps.jsonl. Steps after a failed one still run, as
# CI's steps don't; the run records each one.
step() {
  local name="$1" folder="$2" started status
  shift 2
  started="$(date +%s%3N)"
  printf '\n=== %s\n' "$name" >> "$RUN_DIR/output.log"
  (cd "$folder" && "$@") >> "$RUN_DIR/output.log" 2>&1
  status=$?
  printf '{"step":"%s","exit":%d,"duration_ms":%d}\n' \
    "$name" "$status" "$(($(date +%s%3N) - started))" >> "$RUN_DIR/steps.jsonl"
  return "$status"
}

# The runner arguments the filters and the order add to a Vitest step, after
# the task's own reporters.
vitest_arguments() {
  export STRESS_VITEST_REPORT="$1"
  args=("--reporter=/stress/vitest-reporter.ts")
  if [[ -n "${STRESS_SEED:-}" ]]; then
    args+=("--sequence.shuffle" "--sequence.seed=$STRESS_SEED")
  fi
  if [[ -n "${STRESS_TEST_NAME:-}" ]]; then
    args+=("--testNamePattern=$STRESS_TEST_NAME")
  fi
  if [[ -n "${STRESS_BROWSER:-}" ]]; then
    args+=("--browser=$STRESS_BROWSER")
  fi
  if [[ -n "${STRESS_FILES:-}" ]]; then
    local file
    for file in $STRESS_FILES; do args+=("$file"); done
  fi
}

lane_repository() {
  local copy="$1"
  if [[ -z "${STRESS_FILES:-}${STRESS_TEST_NAME:-}" ]]; then
    export PB_USE_CASE_LANE=repository
    export PB_USE_CASE_EVIDENCE_DIR="$RUN_DIR/use-case-evidence"
  fi
  vitest_arguments "$RUN_DIR/vitest.json"
  step test:repository "$copy" mise run //apps/web:test:repository "${args[@]}"
}

lane_server() {
  local copy="$1"
  if [[ -z "${STRESS_FILES:-}${STRESS_TEST_NAME:-}" ]]; then
    export PB_USE_CASE_LANE=server
    export PB_USE_CASE_EVIDENCE_DIR="$RUN_DIR/use-case-evidence"
  fi
  vitest_arguments "$RUN_DIR/vitest.json"
  step test:server "$copy" mise run //apps/web:test:server "${args[@]}"
}

lane_ui_integration() {
  local copy="$1" task=test:ui-integration
  # The requested revision can predate the suite rename.
  if ! grep -qxF '[tasks."test:ui-integration"]' "$copy/apps/web/mise.toml"; then
    task=test:browser
  fi
  if [[ -z "${STRESS_FILES:-}${STRESS_TEST_NAME:-}${STRESS_BROWSER:-}" ]]; then
    export PB_USE_CASE_LANE=browser
    export PB_USE_CASE_EVIDENCE_DIR="$RUN_DIR/use-case-evidence"
  fi
  vitest_arguments "$RUN_DIR/vitest.json"
  step test:ui-integration "$copy" mise run --skip-deps "//apps/web:$task" "${args[@]}"
}

lane_playwright() {
  local copy="$1" file task="test:$STRESS_LANE"
  args=("--reporter=line,json")
  if [[ "$STRESS_LANE" == built-site && -z "${STRESS_FILES:-}${STRESS_TEST_NAME:-}${STRESS_BROWSER:-}" ]]; then
    export PB_USE_CASE_LANE=system
    export PB_USE_CASE_EVIDENCE_DIR="$RUN_DIR/use-case-evidence"
  fi
  if [[ -n "${STRESS_TEST_NAME:-}" ]]; then args+=("--grep=$STRESS_TEST_NAME"); fi
  if [[ -n "${STRESS_BROWSER:-}" ]]; then args+=("--project=$STRESS_BROWSER"); fi
  if [[ -n "${STRESS_FILES:-}" ]]; then
    for file in $STRESS_FILES; do args+=("$file"); done
  fi
  if ! grep -qxF '[tasks."test:built-site"]' "$copy/apps/web/mise.toml"; then
    # Older checkouts run both file trees through test:system.
    task=test:system
    if [[ "$STRESS_LANE" != built-site && -z "${STRESS_FILES:-}" ]]; then
      args+=("test/$STRESS_LANE/")
    fi
  fi
  NEXT_TELEMETRY_DISABLED=1 PLAYWRIGHT_JSON_OUTPUT_NAME="$RUN_DIR/playwright.json" \
    step "test:$STRESS_LANE" "$copy" mise run --skip-deps "//apps/web:$task" "${args[@]}"
}

lane_migration_upgrade() {
  local copy="$1" base
  base="$(git -C "$copy" rev-parse --verify "${STRESS_MIGRATION_BASE:-HEAD^1}^{commit}")" ||
    die "no migration base ${STRESS_MIGRATION_BASE:-HEAD^1}"
  MIGRATION_BASE="$base" step test:migration-upgrade "$copy" \
    mise run //apps/web:test:migration-upgrade
}

# A cgroup v2 memory counter of this container: oom_kill or peak.
memory_count() {
  if [[ "$1" == peak ]]; then
    cat /sys/fs/cgroup/memory.peak 2>/dev/null || printf 0
  else
    sed -n "s/^$1 //p" /sys/fs/cgroup/memory.events 2>/dev/null || printf 0
  fi
}

start_cpu_load() {
  local worker
  local count="${STRESS_CPU_LOAD_WORKERS:-0}"
  CPU_LOAD_PIDS=()
  trap stop_cpu_load EXIT
  trap 'exit 130' INT
  trap 'exit 143' TERM
  for ((worker = 0; worker < count; worker++)); do
    yes > /dev/null &
    CPU_LOAD_PIDS+=("$!")
  done
}

stop_cpu_load() {
  if (( ${#CPU_LOAD_PIDS[@]} > 0 )); then
    kill "${CPU_LOAD_PIDS[@]}" 2>/dev/null || true
    wait "${CPU_LOAD_PIDS[@]}" 2>/dev/null || true
  fi
}

run() {
  local copy="$WORK/copy-$1" status started oom_kills
  RUN_DIR="$2"
  oom_kills="$(memory_count oom_kill)"
  mkdir -p "$RUN_DIR"
  : > "$RUN_DIR/output.log"
  : > "$RUN_DIR/steps.jsonl"
  clean_copy "$copy"
  started="$(date +%s%3N)"
  start_cpu_load
  case "$STRESS_LANE" in
    repository) lane_repository "$copy" ;;
    server) lane_server "$copy" ;;
    scripts) step test:scripts "$copy" mise run //apps/web:test:scripts ;;
    ui-integration) lane_ui_integration "$copy" ;;
    system | acceptance | built-site) lane_playwright "$copy" ;;
    migration-upgrade) lane_migration_upgrade "$copy" ;;
    *) die "unknown lane $STRESS_LANE" ;;
  esac
  status=$?
  trap - EXIT
  stop_cpu_load
  collect_evidence "$copy" "$RUN_DIR"
  # The kernel's out-of-memory kills in the container during the run, in
  # any copy, and the most memory it has used since it started.
  printf '{"exit":%d,"duration_ms":%d,"oom_kills":%d,"memory_peak_bytes":%d}\n' \
    "$status" "$(($(date +%s%3N) - started))" \
    "$(($(memory_count oom_kill) - oom_kills))" "$(memory_count peak)" \
    > "$RUN_DIR/exit.json"
  return "$status"
}

case "${1:-}" in
  start) start ;;
  prepare) prepare "$2" "$3" ;;
  run) run "$2" "$3" ;;
  *) die "usage: container.sh start | prepare SHA COPIES | run COPY RUN_DIR" ;;
esac
