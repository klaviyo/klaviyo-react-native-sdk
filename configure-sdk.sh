#!/bin/bash

# Help documentation
function show_help() {
  cat << EOF
Klaviyo SDK Configuration Script

This script configures the Klaviyo Android and Swift SDK dependencies for the
React Native SDK. It can be run with command line arguments, outlined below.
Or, without options the script runs in interactive mode with a menu interface.

OPTIONS:
  -h, --help
      Show this help message and exit

  -l, --local
      Convenience flag to configure both SDKs with their default local paths
      (../klaviyo-android-sdk and ../klaviyo-swift-sdk, siblings of this repo)

  -a, --android[=<value>]
      Specify Android SDK configuration:
        - A released version (X.Y.Z, optionally -alpha/-beta/-rc) gives a release pin
        - A branch, commit hash or filepath to local SDK gives a dev pin
        - Default: If --local, ../../klaviyo-android-sdk, else cached version in gradle.properties

  -i, --ios[=<value>]
      Specify iOS/Swift SDK configuration:
        - A released version (X.Y.Z, optionally -alpha/-beta/-rc) gives a release pin. The native SDK is
          installed as CocoaPods, the default, so the example Podfile's KLAVIYO_NATIVE_VIA_SPM is set to 'false'
        - A branch name or commit hash gives a dev pin. It links through Swift Package Manager, resolved from
          GitHub, so it must be pushed, and KLAVIYO_NATIVE_VIA_SPM is set to 'true'
        - A filepath to a local klaviyo-swift-sdk checkout gives an internal dev link that sees uncommitted
          native edits, also through Swift Package Manager (the path is stored as an absolute path in the
          podspec and helper)
        - Default: If --local, ../klaviyo-swift-sdk, else the version already in the podspecs

  -s, --skip-pod-install
      Skip running 'pod install' after iOS configuration

EXAMPLES:
  # Use both local SDKs with default paths
  ./configure-sdk.sh --local

  # Release pin: both SDKs to released versions
  ./configure-sdk.sh --android 4.7.0 --ios 5.7.0

  # Dev pin: a branch, commit or filepath
  ./configure-sdk.sh --android [branch/commit/filepath]
  ./configure-sdk.sh --ios [branch/commit/filepath]
EOF
}

# Matches the released-version regex in .github/scripts/check-native-pins.sh
function is_release_version() {
  [[ "$1" =~ ^[0-9]+\.[0-9]+\.[0-9]+(-(alpha|beta|rc)(\.?[0-9]+)?)?$ ]]
}

# Default SDK paths
DEFAULT_ANDROID_SDK_PATH="../../klaviyo-android-sdk"
DEFAULT_IOS_SDK_PATH="../klaviyo-swift-sdk" # relative to this repo's root
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

# Parse command line arguments
is_local=false
android_value=""
ios_value=""
skip_pod_install=false

while [[ $# -gt 0 ]]; do
  case $1 in
    -h|--help)
      show_help
      exit 0
      ;;
    -l|--local)
      is_local=true
      shift
      ;;
    -a|--android)
      # Check if next arg exists and isn't a flag
      if [[ -n "$2" && ! "$2" =~ ^- ]]; then
        android_value="$2"
        shift 2
      else
        android_value="default"
        shift
      fi
      ;;
    --android=*)
      android_value="${1#*=}"
      shift
      ;;
    -i|--ios)
      # Check if next arg exists and isn't a flag
      if [[ -n "$2" && ! "$2" =~ ^- ]]; then
        ios_value="$2"
        shift 2
      else
        ios_value="default"
        shift
      fi
      ;;
    --ios=*)
      ios_value="${1#*=}"
      shift
      ;;
    -s|--skip-pod-install)
      skip_pod_install=true
      shift
      ;;
    -*)
      # Handle combined short flags (e.g., -lia, -la, -li)
      if [[ ${#1} -gt 2 ]]; then
        flags="${1#-}"
        for ((i=0; i<${#flags}; i++)); do
          case "${flags:$i:1}" in
            l) is_local=true ;;
            a) android_value="default" ;;
            i) ios_value="default" ;;
            s) skip_pod_install=true ;;
            h) show_help; exit 0 ;;
            *)
              echo "Unknown flag: -${flags:$i:1}"
              echo "Run '$0 --help' for usage information"
              exit 1
              ;;
          esac
        done
        shift
      else
        echo "Unknown option: $1"
        echo "Run '$0 --help' for usage information"
        exit 1
      fi
      ;;
    *)
      echo "Unknown option: $1"
      echo "Run '$0 --help' for usage information"
      exit 1
      ;;
  esac
done

# Interactive menu helper function
function choose_from_menu() {
    local prompt="$1" outvar="$2"
    shift
    shift
    local options=("$@") cur=0 count=$# index=0

    # Display prompt
    echo -n "$prompt"
    echo
    echo

    # Save cursor position
    tput sc

    while true; do
        # Restore cursor position
        tput rc

        # Display menu options
        for ((i=0; i<count; i++)); do
            if [[ "$i" == "$cur" ]]; then
                echo -e " \033[38;5;41m>\033[0m\033[38;5;35m${options[$i]}\033[0m"
            else
                echo "  ${options[$i]}"
            fi
        done
        echo

        # Read pressed key
        read -rsn1 key
        if [[ $key == $'\x1b' ]]; then
            read -rsn2 key
            case $key in
                '[A') # Up arrow
                    cur=$(( $cur - 1 ))
                    [ "$cur" -lt 0 ] && cur=$((count - 1))
                    ;;
                '[B') # Down arrow
                    cur=$(( $cur + 1 ))
                    [ "$cur" -ge $count ] && cur=0
                    ;;
            esac
        elif [[ $key == "" ]]; then # Enter key
            break
        fi
    done

    # Pass chosen selection to caller
    eval "$outvar='${options[$cur]}'"
}

# Interactive mode: prompt for all configuration choices if none were provided as arguments
if [[ "$is_local" == false && -z "$android_value" && -z "$ios_value" ]]; then
  tput clear
  echo "This script will help you configure the Klaviyo Android and Swift SDK dependencies"
  echo

  # Ask for configuration type
  config_type=""
  local_option="Local paths"
  remote_option="Remote (branch/commit/version)"
  choose_from_menu "Choose configuration type:" config_type "$local_option" "$remote_option"

  case "$config_type" in
    "$local_option")
      echo
      echo "A relative path should be relative to ./android"
      read -rp "Enter the path to klaviyo-android-sdk (default: $DEFAULT_ANDROID_SDK_PATH): " android_value
      android_value="${android_value:-$DEFAULT_ANDROID_SDK_PATH}"
      echo

      echo "A relative path should be relative to this repo's root"
      read -rp "Enter the path to klaviyo-swift-sdk (default: $DEFAULT_IOS_SDK_PATH): " ios_value
      ios_value="${ios_value:-$DEFAULT_IOS_SDK_PATH}"
      ;;
    "$remote_option")
      read -rp "Enter the Android SDK version, branch, or commit hash (default: gradle.properties): " android_value
      android_value="${android_value:-gradle.properties}"

      read -rp "Enter the iOS SDK version, branch, or commit hash (default: podspec): " ios_value
      ios_value="${ios_value:-podspec}"
      ;;
  esac

  # Pod install prompt
  if [[ "$ios_value" != "skip" && "$skip_pod_install" != true ]]; then
    echo
    read -rp "Do you want to run 'pod install'? (Y/n): " response
    response=${response:-y}
    if [[ ! "$response" =~ ^[yY]$ ]]; then
      skip_pod_install=true
    fi
  fi
else
  # Non-interactive mode: process defaults and implicit skips
  if [[ -z "$android_value" && -z "$ios_value" ]]; then
    # If neither platform specified, default both
    android_value="default"
    ios_value="default"
  elif [[ -n "$android_value" || -n "$ios_value" ]]; then
    # Implicit skip logic: if one platform specified, skip the other
    [[ -z "$android_value" ]] && android_value="skip"
    [[ -z "$ios_value" ]] && ios_value="skip"
  fi

  if [[ "$is_local" == true ]]; then
    # Local flag: "default" means local paths
    [[ "$android_value" == "default" ]] && android_value="$DEFAULT_ANDROID_SDK_PATH"
    [[ "$ios_value" == "default" ]] && ios_value="$DEFAULT_IOS_SDK_PATH"
  else
    # No local flag: "default" means gradle.properties for Android, podspec for iOS
    [[ "$android_value" == "default" ]] && android_value="gradle.properties"
    [[ "$ios_value" == "default" ]] && ios_value="podspec"
  fi
fi

# Toggle Android composite build mode
function configure_android_local_properties() {
  local android_dir="$1" # Directory to modify (i.e. SDK or Example)
  local enabled="$2" # true or false
  local sdk_path="$3" # path to local Android SDK
  local local_properties_file="$android_dir/local.properties"
  local template_file="$android_dir/local.properties.template"

  # Check if local.properties exists, if not, copy from template
  if [ ! -f "$local_properties_file" ]; then
    if [ -f "$template_file" ]; then
      cp "$template_file" "$local_properties_file"
      echo "Copied $template_file to $local_properties_file"
    else
      echo "Template file $template_file not found. Cannot create $local_properties_file."
      exit 1
    fi
  fi

  # Ensure localCompositeBuild is present and set to requested value
  if ! grep -q "^localCompositeBuild=" "$local_properties_file"; then
    echo "localCompositeBuild=$enabled" >> "$local_properties_file"
    echo "Added localCompositeBuild=$enabled to $local_properties_file"
  else
    sed -i '' "s/^localCompositeBuild=.*/localCompositeBuild=$enabled/" "$local_properties_file"
    echo "Updated localCompositeBuild to $enabled in $local_properties_file"
  fi

  # Ensure localSdkPath is set in local.properties
  if [[ -n "$sdk_path" ]]; then
    if ! grep -q "^localSdkPath=" "$local_properties_file"; then
      echo "localSdkPath=$sdk_path" >> "$local_properties_file"
      echo "Added localSdkPath=$sdk_path to $local_properties_file"
    else
      sed -i '' "s|^localSdkPath=.*|localSdkPath=$sdk_path|" "$local_properties_file"
      echo "Updated localSdkPath to $sdk_path in $local_properties_file"
    fi
  fi
}

# Configure Android SDK version/path
function configure_android_gradle() {
  local android_sdk_version="$1"
  local property_file="./android/gradle.properties"
  local property_key="KlaviyoReactNativeSdk_klaviyoAndroidSdkVersion"
  local saved_comment="# saved:"
  local cached_version
  local save_cached=true

  # Always restore from saved comment first if it exists
  if grep -q "^$saved_comment" "$property_file"; then
    cached_version=$(grep "^$saved_comment" "$property_file" | sed "s/^$saved_comment //")
    # Remove the saved comment line
    sed -i '' "/^$saved_comment/d" "$property_file"
    # Update the property value
    sed -i '' "s|^$property_key=.*|$property_key=$cached_version|" "$property_file"
  else
    cached_version=$(grep "^$property_key=" "$property_file" | cut -d'=' -f2)
  fi

  if [[ "$android_sdk_version" =~ ^(\.\./|\./|~|/) ]]; then
    # Configure local.properties for composite build
    configure_android_local_properties "./android" "true" "$android_sdk_version"
    configure_android_local_properties "./example/android" "true" "../$android_sdk_version"

    echo "Targeting Android SDK path: $android_sdk_version"
  else
    # Reset local.properties file
    configure_android_local_properties "./android" "false"
    configure_android_local_properties "./example/android" "false"

    # Validate and format SDK version (semantic version or commit hash are unchanged, else assume it is a branch name)
    if [[ "$android_sdk_version" == "gradle.properties" ]]; then
      save_cached=false
      echo "Resetting to gradle.properties version: $cached_version"
      android_sdk_version="$cached_version"
    elif is_release_version "$android_sdk_version"; then
      save_cached=false
    elif [[ ! "$android_sdk_version" =~ ^[a-f0-9]{7,40}$ ]]; then
      # Replace slashes with tildes and append "-SNAPSHOT"
      android_sdk_version="${android_sdk_version//\//~}-SNAPSHOT"
    fi

    echo "Targeting Android SDK version: $android_sdk_version"
  fi

  # Add saved comment above the property
  if [[ "$save_cached" == true ]]; then
    sed -i '' "/^$property_key=/i\\
$saved_comment $cached_version
" "$property_file"
  fi

  sed -i '' "s|^$property_key=.*|$property_key=$android_sdk_version|" "$property_file"

  echo "You should clean/sync gradle now in the IDE."
}

# Reusable function to configure the native iOS SDK version.
# Two files declare it through `klaviyo_swift_version` / `klaviyo_swift_requirement`:
# the SDK podspec and the extension helper (ios/klaviyo_extension_spm.rb).
# A release pin is installed as CocoaPods, the default. A branch or commit pin is linked through Swift Package
# Manager, which the example Podfile opts in to with KLAVIYO_NATIVE_VIA_SPM.
function configure_pods() {
  swift_sdk_version="$1"
  local podspecs=(
    "./klaviyo-react-native-sdk.podspec"
    "./ios/klaviyo_extension_spm.rb"
  )

  if [[ "$swift_sdk_version" == "podspec" ]]; then
    echo "iOS: leaving the native SDK requirement as it is in the podspecs"
    return
  fi

  local requirement version_line
  local sdk_url="https://github.com/klaviyo/klaviyo-swift-sdk.git"
  if is_release_version "$swift_sdk_version"; then
    version_line="  klaviyo_swift_version = \"$swift_sdk_version\""
    requirement='{ kind: "exactVersion", version: klaviyo_swift_version }'
  elif [[ "$swift_sdk_version" =~ ^(\./|\.\./|/|~).* ]]; then
    local sdk_dir="${swift_sdk_version/#\~/$HOME}"
    if [[ ! -f "$sdk_dir/Package.swift" ]]; then
      echo "Error: no Package.swift in '$swift_sdk_version', expected a klaviyo-swift-sdk checkout." >&2
      exit 1
    fi
    sdk_url="$(cd "$sdk_dir" && pwd)"
    version_line=""
    requirement=""
  elif [[ "$swift_sdk_version" =~ ^[a-f0-9]{7,40}$ ]]; then
    version_line="  klaviyo_swift_version = \"$swift_sdk_version\""
    requirement='{ kind: "revision", revision: klaviyo_swift_version }'
  else
    version_line="  klaviyo_swift_version = \"$swift_sdk_version\""
    requirement='{ kind: "branch", branch: klaviyo_swift_version }'
  fi

  local spec
  for spec in "${podspecs[@]}"; do
    if ! grep -qE '^[[:space:]]*klaviyo_swift_version[[:space:]]*=' "$spec" || ! grep -qE '^[[:space:]]*klaviyo_swift_requirement[[:space:]]*=' "$spec" || ! grep -qE '^[[:space:]]*klaviyo_swift_url[[:space:]]*=' "$spec"; then
      echo "Error: $spec has no klaviyo_swift_version / klaviyo_swift_requirement / klaviyo_swift_url lines to edit." >&2
      exit 1
    fi
    # Keep the replacement text free of sed metacharacters: branch names may contain '/' and '&'.
    # A local path leaves the version and requirement as they are, because the requirement is ignored.
    # shellcheck disable=SC2016  # `$_` is Ruby's current line, not a shell variable
    SDK_VERSION_LINE="$version_line" SDK_REQUIREMENT="  klaviyo_swift_requirement = $requirement" \
    SDK_URL_LINE="  klaviyo_swift_url = \"$sdk_url\"" \
      ruby -i -pe '
        $_ = ENV["SDK_VERSION_LINE"] + "\n" if !ENV["SDK_VERSION_LINE"].empty? && $_ =~ /^\s*klaviyo_swift_version\s*=/
        $_ = ENV["SDK_REQUIREMENT"] + "\n" if !ENV["SDK_VERSION_LINE"].empty? && $_ =~ /^\s*klaviyo_swift_requirement\s*=/
        $_ = ENV["SDK_URL_LINE"] + "\n" if $_ =~ /^\s*klaviyo_swift_url\s*=/
      ' "$spec"
    echo "Set native iOS SDK requirement to '$swift_sdk_version' in $spec"
  done

  # A release uses the CocoaPods default. A branch or commit can only be linked through Swift Package Manager,
  # so the example Podfile opts in to it.
  local via_spm=true
  is_release_version "$swift_sdk_version" && via_spm=false
  sed -i '' -E "s/^(ENV\['KLAVIYO_NATIVE_VIA_SPM'\] = ')[a-z]*(')/\1$via_spm\2/" ./example/ios/Podfile

  # Keep the example's extension pod (used with CocoaPods) on the same release.
  if is_release_version "$swift_sdk_version"; then
    sed -i '' -E "s/(pod 'KlaviyoSwiftExtension', ')[^']*(' unless ENV)/\1$swift_sdk_version\2/" ./example/ios/Podfile
    # Swift Package Manager mode links the package into the example's extension target in the Xcode project. The
    # Podfile always calls klaviyo_link_extension_spm, which removes that link on the next 'pod install' now that the
    # switch is off, so the extension does not link the native SDK twice.
    if grep -q 'klaviyo-swift-sdk' ./example/ios/KlaviyoReactNativeSdkExample.xcodeproj/project.pbxproj; then
      echo "Note: the example's Xcode project still links the klaviyo-swift-sdk package from Swift Package Manager mode."
      echo "      'pod install' removes it, because the Podfile switch is now off. Run it before building."
    fi
  fi

  if ! is_release_version "$swift_sdk_version"; then
    echo "Note: '$swift_sdk_version' is a dev pin, so .github/scripts/check-native-pins.sh will fail until you pin a released version."
  fi
}

# Execute configuration based on values
if [[ "$android_value" != "skip" ]]; then
  configure_android_gradle "$android_value"
  echo
fi

if [[ "$ios_value" != "skip" ]]; then
  configure_pods "$ios_value"

  # Re-running `pod install` regenerates the Pods project for the new pin: exact Klaviyo pods by default, or the Swift
  # package requirement when the example opts in to Swift Package Manager (Xcode resolves it when it builds).
  if [[ "$skip_pod_install" == true ]]; then
    echo "Skipped pod install"
  else
    echo "Running 'pod install'..."
    cd ./example/ios || { echo "Error: Directory ./example/ios not found."; exit 1; }
    bundle exec pod install
    echo "Pod install completed successfully."
  fi
fi
