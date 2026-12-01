#!/usr/bin/env bash
set -euo pipefail
shopt -s nullglob

cache="${RUNNER_TEMP:?}/playwright-debs"
if [[ -f "$cache/complete" ]]; then
  packages=("$cache"/*.deb)
  if (( ${#packages[@]} )); then
    # Apt acquires local deb files through the same mechanism as downloads.
    # Disable the remote sources while allowing it to acquire these files.
    sudo apt-get -o Dir::Etc::sourcelist=/dev/null -o Dir::Etc::sourceparts=- \
      install -y --no-install-recommends "${packages[@]}"
  fi
  echo "Installed Playwright system packages from cache (${#packages[@]} archives)."
  exit 0
fi

# Use an empty archive directory so the cache contains only the packages
# needed by Playwright on this runner image.
archives="$(mktemp -d)"
config=/etc/apt/apt.conf.d/99-playwright-ci
trap 'sudo rm -rf -- "$archives"; sudo rm -f -- "$config"' EXIT
chmod 755 "$archives"
printf '%s\n' \
  "Dir::Cache::archives \"$archives\";" \
  'Acquire::Retries "0";' \
  'Acquire::http::Timeout "20";' \
  'Acquire::https::Timeout "20";' \
  'APT::Update::Error-Mode "any";' \
  'Binary::apt-get::APT::Keep-Downloaded-Packages "true";' |
  sudo tee "$config" >/dev/null

# The deadline runs as root so it can stop apt and release the package
# lock before the retry. Use mise's Node even under sudo's restricted PATH.
install=(sudo timeout --kill-after=5s 130s "$(command -v node)" ./node_modules/.bin/playwright install-deps chromium webkit)
if ! "${install[@]}"; then
  echo "::warning::Playwright system package installation failed. Retrying once."
  "${install[@]}"
fi

mkdir -p "$cache"
packages=("$archives"/*.deb)
if (( ${#packages[@]} )); then
  cp -- "${packages[@]}" "$cache/"
fi
touch "$cache/complete"
echo "Cached ${#packages[@]} Playwright system package archives."
