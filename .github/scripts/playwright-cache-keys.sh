#!/usr/bin/env bash
set -euo pipefail

version="$(node -p 'require("playwright-core/package.json").version')"
# The browsers that the install steps and playwright-system-packages.sh
# install. Naming them in both keys makes a cache saved for other browsers
# miss, so a job never restores a cache without one of them.
browsers=chromium-webkit-firefox
{
  printf 'browsers=playwright-browsers-shell-v1-%s-%s-%s-%s-%s\n' "$RUNNER_OS" "$RUNNER_ARCH" "${ImageOS:?}" "$version" "$browsers"
  # Offline package installation needs the same installed package versions.
  printf 'packages=playwright-debs-v2-%s-%s-%s-%s-%s\n' "$RUNNER_ARCH" "${ImageOS:?}" "${ImageVersion:?}" "$version" "$browsers"
} >> "$GITHUB_OUTPUT"
