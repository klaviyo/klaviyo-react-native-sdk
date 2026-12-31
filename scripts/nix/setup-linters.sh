#!/usr/bin/env bash
#
# Installs the pinned ktlint and SwiftLint used by `yarn lint` into
# $KLAVIYO_TOOLS_DIR. Linux x86_64 only. Anything already installed is left
# alone.
set -euo pipefail

KTLINT_VERSION="1.1.0"
KTLINT_SHA256="67231a8a2ac724e2ef411abe95043eb73f8b9ee803db559a33821e5361e018af"
SWIFTLINT_VERSION="0.65.1"
SWIFTLINT_SHA256="caeed6f4a679c35539ffaf124f6c4ab4a8416917f7d8796279dc52b74026059d"

log() { echo "==> $*" >&2; }

fetch() {
  local url="$1" dest="$2" sha="$3"
  curl -fsSL --retry 3 -o "$dest" "$url"
  echo "$sha  $dest" | sha256sum -c --quiet -
}

mkdir -p "$KLAVIYO_TOOLS_DIR/bin"
tmp=""
trap '[ -z "$tmp" ] || rm -rf "$tmp"' EXIT

make_tmp() {
  [ -n "$tmp" ] || tmp="$(mktemp -d "$KLAVIYO_TOOLS_DIR/tmp.XXXXXX")"
}

ktlint="$KLAVIYO_TOOLS_DIR/ktlint-$KTLINT_VERSION/ktlint"
if [ ! -x "$ktlint" ]; then
  log "installing ktlint $KTLINT_VERSION"
  make_tmp
  fetch "https://github.com/pinterest/ktlint/releases/download/$KTLINT_VERSION/ktlint" "$tmp/ktlint" "$KTLINT_SHA256"
  chmod +x "$tmp/ktlint"
  mkdir -p "$(dirname "$ktlint")"
  mv "$tmp/ktlint" "$ktlint"
fi

swiftlint="$KLAVIYO_TOOLS_DIR/bin/swiftlint"
marker="$KLAVIYO_TOOLS_DIR/bin/.swiftlint-$SWIFTLINT_VERSION"
if [ ! -x "$swiftlint" ] || [ ! -f "$marker" ]; then
  log "installing swiftlint $SWIFTLINT_VERSION"
  make_tmp
  fetch "https://github.com/realm/SwiftLint/releases/download/$SWIFTLINT_VERSION/swiftlint_linux_amd64.zip" "$tmp/swiftlint.zip" "$SWIFTLINT_SHA256"
  unzip -q "$tmp/swiftlint.zip" swiftlint-static -d "$tmp"
  chmod +x "$tmp/swiftlint-static"
  mv "$tmp/swiftlint-static" "$swiftlint"
  rm -f "$KLAVIYO_TOOLS_DIR"/bin/.swiftlint-*
  touch "$marker"
fi
