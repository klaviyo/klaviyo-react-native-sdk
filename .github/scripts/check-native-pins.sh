#!/usr/bin/env bash
# Fails unless every Klaviyo native SDK dependency is pinned to a released
# version: no commit SHA, branch, SNAPSHOT or local path on Android, and on iOS
# an exactVersion Swift Package Manager requirement (spm_dependency) of a released
# version, from the GitHub URL, in the podspec and the extension helper (ios/klaviyo_extension_spm.rb), with no Klaviyo
# CocoaPods dependency or override except the opt-in legacy fallback's exact pins.
#
# Usage: check-native-pins.sh   (run from the repo root)
set -euo pipefail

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

android=$(sed -n 's/^KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion=//p' android/gradle.properties | tr -d '[:space:]')
if ! [[ "$android" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.?[0-9]+)?)?$ ]]; then
  errors+=("android/gradle.properties: KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion is '${android}', not a released version")
fi

released_re='^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.?[0-9]+)?)?$'

# The podspec may only carry Klaviyo CocoaPods dependencies in the opt-in legacy fallback
# (KLAVIYO_NATIVE_VIA_COCOAPODS), and only pinned to klaviyo_swift_version. Anything else, such as an
# unpinned or ranged s.dependency, would reintroduce the silent fallback to trunk's frozen 5.6.0.
podspec_dep_ok="^[[:space:]]*s\\.dependency[[:space:]]+[\"']Klaviyo(Swift|Location|Forms)[\"'],[[:space:]]*klaviyo_swift_version([[:space:]]+if[[:space:]]+ENV\\['KLAVIYO_INCLUDE_(LOCATION|FORMS)'\\][[:space:]]*!=[[:space:]]*'false')?[[:space:]]*$"
while IFS= read -r line; do
  errors+=("klaviyo-react-native-sdk.podspec: Klaviyo CocoaPods dependency must be exactly pinned to klaviyo_swift_version: ${line}")
done < <(grep -E "^[[:space:]]*s\.dependency[[:space:]]*\(?[[:space:]]*['\"]Klaviyo[A-Za-z]*['\"]" <(ruby_statements klaviyo-react-native-sdk.podspec) | grep -vE "$podspec_dep_ok" || true)

# Each spec that links a native product must use an exactVersion requirement of a released version.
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
  url=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_url[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' "$spec" | head -1)
  if [ "$url" != "https://github.com/klaviyo/klaviyo-swift-sdk.git" ]; then
    errors+=("${spec}: klaviyo_swift_url is '${url}', not the GitHub URL (a local checkout is for internal dev only)")
  fi
  if [ "$spec" = "klaviyo-react-native-sdk.podspec" ]; then
    if ! grep -qE "requirement:[[:space:]]*klaviyo_swift_requirement" <(ruby_statements "$spec"); then
      errors+=("${spec}: spm_dependency does not use klaviyo_swift_requirement")
    fi
  elif ! grep -qE "pkg\.requirement[[:space:]]*=[[:space:]]*klaviyo_swift_requirement" "$spec"; then
    errors+=("${spec}: the package reference does not use klaviyo_swift_requirement")
  fi
done

# The example Podfile may list only the legacy fallback's extension pod: the podspec's exact version,
# and only when KLAVIYO_NATIVE_VIA_COCOAPODS is set. No git, branch, commit or path overrides.
podspec_ver=$(sed -n -E 's/^[[:space:]]*klaviyo_swift_version[[:space:]]*=[[:space:]]*"([^"]*)".*/\1/p' klaviyo-react-native-sdk.podspec | head -1)
podspec_ver_re=${podspec_ver//./\\.}
podfile_pod_ok="^[[:space:]]*pod[[:space:]]+['\"]KlaviyoSwiftExtension['\"],[[:space:]]*['\"]${podspec_ver_re}['\"][[:space:]]+if[[:space:]]+ENV\\['KLAVIYO_NATIVE_VIA_COCOAPODS'\\][[:space:]]*==[[:space:]]*'true'[[:space:]]*$"
while IFS= read -r line; do
  errors+=("example/ios/Podfile: Klaviyo CocoaPod other than the legacy fallback pinned to ${podspec_ver}: ${line}")
done < <(grep -E "^[[:space:]]*pod[[:space:]]*\(?[[:space:]]*['\"]Klaviyo(Core|Swift|SwiftExtension|Forms|Location)['\"]" <(ruby_statements example/ios/Podfile) | grep -vE "$podfile_pod_ok" || true)

if [ "${#errors[@]}" -gt 0 ]; then
  for e in "${errors[@]}"; do
    echo "::error::${e}"
  done
  echo "::error::Revert the native SDK pin and bump to released native SDK versions before releasing: run ./configure-sdk.sh --android <version> --ios <version>."
  exit 1
fi

echo "Native SDK dependencies are pinned to released versions (Android ${android}, iOS ${ios})"
