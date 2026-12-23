#!/usr/bin/env bash
# Prepares wandyhwarang for a software-factory run, on a fresh ubuntu-latest runner with
# no secrets: puts Node.js 22 on the path and installs dependencies, so the
# agent can run npm test and npm run build in frontend/ straight away.
#
# Runs as a GitHub Actions step, so what it writes to $GITHUB_PATH reaches the
# agent's later steps.
set -euo pipefail

if [[ "$(node --version 2>/dev/null)" != v22.* ]]; then
  version=$(curl -fsSL https://nodejs.org/dist/index.json \
    | python3 -c 'import json,sys; print(next(r["version"] for r in json.load(sys.stdin) if r["version"].startswith("v22.")))')
  dir="${RUNNER_TEMP:-/tmp}/node-$version"
  mkdir -p "$dir"
  file="node-$version-linux-x64.tar.xz"
  curl -fsSL -o "$dir.tar.xz" "https://nodejs.org/dist/$version/$file"
  expected=$(curl -fsSL "https://nodejs.org/dist/$version/SHASUMS256.txt" | awk -v f="$file" '$2 == f {print $1}')
  echo "$expected  $dir.tar.xz" | sha256sum -c --quiet
  tar -xJf "$dir.tar.xz" -C "$dir" --strip-components=1
  export PATH="$dir/bin:$PATH"
  if [[ -n "${GITHUB_PATH:-}" ]]; then echo "$dir/bin" >> "$GITHUB_PATH"; fi
fi
node --version

cd frontend
npm ci --no-audit --no-fund
