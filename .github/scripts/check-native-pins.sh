#!/usr/bin/env bash
# Fails unless the native Klaviyo SDKs are pinned to released versions, so a release never
# ships a branch, a commit or a local checkout.
#
# Android (android/gradle.properties):
#   - KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion is a released version: no commit SHA,
#     branch, SNAPSHOT or local path.
#
# iOS Swift Package Manager (klaviyo-react-native-sdk.podspec and the extension helper
# ios/klaviyo_extension_spm.rb):
#   - klaviyo_swift_version is a released version.
#   - klaviyo_swift_requirement is an exactVersion requirement.
#   - klaviyo_swift_url is the GitHub URL (a local checkout is for internal development only).
#   - The package reference uses klaviyo_swift_requirement.
#   - Both files declare the same klaviyo_swift_version, so the app and the extension never ask
#     SwiftPM for two exact versions of one package.
#
# iOS CocoaPods (the default path):
#   - The podspec lists Klaviyo pods only as s.dependency pinned exactly to klaviyo_swift_version.
#   - The example Podfile lists only the extension pod (KlaviyoSwiftExtension), at that same version.
#   - The example Podfile does not opt in to SPM (KLAVIYO_NATIVE_VIA_SPM stays 'false'), because
#     a branch, a commit or a local checkout can only be linked through SPM.
#
# Usage: check-native-pins.sh [--urls-only]   (run from the repo root)
#   --urls-only  Run only the klaviyo_swift_url check. Every pull request runs this one (ci.yml), because a
#                committed local path would break PR CI and git-branch installs. The rest runs only at release,
#                since a rel branch may legitimately carry a branch or commit pin.
set -euo pipefail

urls_only=false
case "${1:-}" in
  --urls-only) urls_only=true ;;
  "") ;;
  *)
    echo "usage: check-native-pins.sh [--urls-only]" >&2
    exit 2
    ;;
esac

errors=()

# Prints Ruby statements one per line: comments stripped (a "#" at line start
# or after whitespace, not "#{" interpolation), blank lines dropped, and calls
# continued across lines (trailing comma, open paren or backslash) joined.
ruby_statements() {
  sed -E -e 's/(^|[[:space:]])#([^{].*)?$//' "$1" | awk '
    /^[[:space:]]*$/ { next }
    { line = (buf == "" ? $0 : buf " " $0) }
    /(,|\(|\\)[[:space:]]*$/ { buf = line; next }
    { print line; buf = "" }
    END { if (buf != "") print buf }'
}

github_url="https://github.com/klaviyo/klaviyo-swift-sdk.git"

# klaviyo_swift_url must be the GitHub URL in each spec that declares it.
check_url() {
  local spec=$1 url
  url=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_url[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' "$spec" | head -1)
  if [ "$url" != "$github_url" ]; then
    errors+=("${spec}: klaviyo_swift_url is '${url}', not the GitHub URL (a local checkout is for internal dev only)")
  fi
}

if [ "$urls_only" = true ]; then
  for spec in klaviyo-react-native-sdk.podspec ios/klaviyo_extension_spm.rb; do
    if [ ! -f "$spec" ]; then
      errors+=("${spec}: file not found")
      continue
    fi
    check_url "$spec"
  done
  if [ "${#errors[@]}" -gt 0 ]; then
    for e in "${errors[@]}"; do
      echo "::error::${e}"
    done
    echo "::error::Do not commit a local klaviyo-swift-sdk checkout. Restore the GitHub URL: run ./configure-sdk.sh --ios <version, branch or commit>."
    exit 1
  fi
  echo "klaviyo_swift_url is the GitHub URL in the podspec and the extension helper"
  exit 0
fi

android=$(sed -n 's/^KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion=//p' android/gradle.properties | tr -d '[:space:]')
if ! [[ "$android" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.?[0-9]+)?)?$ ]]; then
  errors+=("android/gradle.properties: KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion is '${android}', not a released version")
fi

released_re='^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.?[0-9]+)?)?$'

# The podspec may only carry Klaviyo CocoaPods dependencies pinned exactly to klaviyo_swift_version. An unpinned
# or ranged s.dependency would resolve to trunk's frozen 5.6.0 without the Specs/ source.
podspec_dep_ok="^[[:space:]]*s\\.dependency[[:space:]]+[\"']Klaviyo(Swift|Location|Forms)[\"'],[[:space:]]*klaviyo_swift_version([[:space:]]+if[[:space:]]+ENV\\['KLAVIYO_INCLUDE_(LOCATION|FORMS)'\\][[:space:]]*!=[[:space:]]*'false')?[[:space:]]*$"
# Mobile Inbox is opt-in, so its flag is true to include (the others are false to exclude). Same exact pin.
podspec_inbox_ok="^[[:space:]]*s\\.dependency[[:space:]]+[\"']KlaviyoInbox[\"'],[[:space:]]*klaviyo_swift_version[[:space:]]+if[[:space:]]+ENV\\['KLAVIYO_INCLUDE_INBOX'\\][[:space:]]*==[[:space:]]*'true'[[:space:]]*$"
while IFS= read -r line; do
  errors+=("klaviyo-react-native-sdk.podspec: Klaviyo CocoaPods dependency must be exactly pinned to klaviyo_swift_version: ${line}")
done < <(grep -E "^[[:space:]]*s\.dependency[[:space:]]*\(?[[:space:]]*['\"]Klaviyo[A-Za-z]*['\"]" <(ruby_statements klaviyo-react-native-sdk.podspec) | grep -vE "$podspec_dep_ok" | grep -vE "$podspec_inbox_ok" || true)

# Each spec that declares the native version must use an exactVersion requirement of a released version.
for spec in klaviyo-react-native-sdk.podspec ios/klaviyo_extension_spm.rb; do
  if [ ! -f "$spec" ]; then
    errors+=("${spec}: file not found")
    continue
  fi
  ios=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' "$spec" | head -1)
  if ! [[ "$ios" =~ $released_re ]]; then
    errors+=("${spec}: klaviyo_swift_version is '${ios}', not a released version")
  fi
  if ! grep -qE "klaviyo_swift_requirement[[:space:]]*=[[:space:]]*\{[[:space:]]*kind:[[:space:]]*\"exactVersion\"" "$spec"; then
    errors+=("${spec}: klaviyo_swift_requirement is not an exactVersion requirement")
  fi
  check_url "$spec"
  if [ "$spec" = "klaviyo-react-native-sdk.podspec" ]; then
    if ! grep -qE "requirement:[[:space:]]*klaviyo_swift_requirement" <(ruby_statements "$spec"); then
      errors+=("${spec}: spm_dependency does not use klaviyo_swift_requirement")
    fi
  elif ! grep -qE "pkg\.requirement[[:space:]]*=[[:space:]]*klaviyo_swift_requirement" "$spec"; then
    errors+=("${spec}: the package reference does not use klaviyo_swift_requirement")
  fi
done

podspec_ver=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' klaviyo-react-native-sdk.podspec | head -1)

# The checks above look at each file alone, so the podspec at one version and the helper at another would both
# pass. ./configure-sdk.sh writes both, so only a hand edit does this. The app and the extension would then ask
# SwiftPM for two exact versions of one package.
helper_ver=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' ios/klaviyo_extension_spm.rb 2>/dev/null | head -1)
if [ -f ios/klaviyo_extension_spm.rb ] && [ "$podspec_ver" != "$helper_ver" ]; then
  errors+=("ios/klaviyo_extension_spm.rb: klaviyo_swift_version is '${helper_ver}', not the podspec's '${podspec_ver}'")
fi

# The example Podfile may list only the extension pod: the podspec's exact version, and only when the example is
# not opted in to Swift Package Manager. No git, branch, commit or path overrides.
podspec_ver_re=${podspec_ver//./\\.}
podfile_pod_ok="^[[:space:]]*pod[[:space:]]+['\"]KlaviyoSwiftExtension['\"],[[:space:]]*['\"]${podspec_ver_re}['\"][[:space:]]+unless[[:space:]]+ENV\\['KLAVIYO_NATIVE_VIA_SPM'\\][[:space:]]*==[[:space:]]*'true'[[:space:]]*$"
while IFS= read -r line; do
  errors+=("example/ios/Podfile: Klaviyo CocoaPod other than the extension pod pinned to ${podspec_ver}: ${line}")
done < <(grep -E "^[[:space:]]*pod[[:space:]]*\(?[[:space:]]*['\"]Klaviyo(Core|Swift|SwiftExtension|Forms|Location)['\"]" <(ruby_statements example/ios/Podfile) | grep -vE "$podfile_pod_ok" || true)

# A release uses the CocoaPods default, so the example must not opt in to Swift Package Manager.
if grep -qE "^[[:space:]]*ENV\['KLAVIYO_NATIVE_VIA_SPM'\][[:space:]]*=[[:space:]]*'true'" <(ruby_statements example/ios/Podfile); then
  errors+=("example/ios/Podfile: KLAVIYO_NATIVE_VIA_SPM is 'true'. A release uses the CocoaPods default; ./configure-sdk.sh --ios <released version> sets it to 'false'.")
fi

if [ "${#errors[@]}" -gt 0 ]; then
  for e in "${errors[@]}"; do
    echo "::error::${e}"
  done
  echo "::error::Revert the native SDK pin and bump to released native SDK versions before releasing: run ./configure-sdk.sh --android <version> --ios <version>."
  exit 1
fi

echo "Native SDK dependencies are pinned to released versions (Android ${android}, iOS ${ios})"
