#!/usr/bin/env bash
#
# Installs the Node.js release named by the .nvmrc file given as $1 (an exact
# x.y.z version) into $KLAVIYO_TOOLS_DIR and prints its bin directory. The
# download is checked against the SHASUMS256.txt published with the release.
# Linux x86_64 only. Anything already installed is left alone.
set -euo pipefail

version="$(tr -d 'v[:space:]' <"$1")"
if [[ ! "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]; then
  echo "error: $1 must name an exact Node.js version, got '$version'" >&2
  exit 1
fi

node="$KLAVIYO_TOOLS_DIR/node-v$version"
if [ ! -x "$node/bin/node" ]; then
  echo "==> installing node $version" >&2
  mkdir -p "$KLAVIYO_TOOLS_DIR"
  tmp="$(mktemp -d "$KLAVIYO_TOOLS_DIR/tmp.XXXXXX")"
  trap 'rm -rf "$tmp"' EXIT
  release="https://nodejs.org/dist/v$version"
  archive="node-v$version-linux-x64.tar.gz"
  curl -fsSL --retry 3 -o "$tmp/$archive" "$release/$archive"
  curl -fsSL --retry 3 -o "$tmp/SHASUMS256.txt" "$release/SHASUMS256.txt"
  (cd "$tmp" && grep "  $archive\$" SHASUMS256.txt | sha256sum -c --quiet -) >&2
  mkdir "$tmp/node"
  tar -xzf "$tmp/$archive" -C "$tmp/node" --strip-components=1
  rm -rf "$node"
  mv "$tmp/node" "$node"
fi
echo "$node/bin"
