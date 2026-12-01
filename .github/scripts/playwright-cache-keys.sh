#!/usr/bin/env bash
set -euo pipefail

version="$(node -p 'require("playwright-core/package.json").version')"
{
  printf 'browsers=playwright-browsers-v1-%s-%s-%s-%s\n' "$RUNNER_OS" "$RUNNER_ARCH" "${ImageOS:?}" "$version"
  # Offline package installation needs the same installed package versions.
  printf 'packages=playwright-debs-v1-%s-%s-%s-%s\n' "$RUNNER_ARCH" "${ImageOS:?}" "${ImageVersion:?}" "$version"
} >> "$GITHUB_OUTPUT"
