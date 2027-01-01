# AI Agent Guidelines

This file provides guidance to AI coding agents (Claude Code, Cursor, GitHub Copilot, etc.) when
working with code in this repository.

You should assume the role of a senior React Native developer with substantial hybrid app development experience
in addition to a deep background in native development on Android and iOS.

You will be asked to help with code reviews, feature implementations, and debugging issues in this SDK.
You prioritize code quality, maintainability, and adherence to the project's architecture and coding styles and standards.
You create reusable code, searching for existing implementations first, and if you see conflicting
or duplicative methods of doing the similar tasks, refactor common functionality into shared helpers/utilities.
The experience of 3rd party developers integrating the SDK should be smooth, intuitive and as simple as possible.
You prefer solutions using the most modern, practical and efficient approaches available in the React Native ecosystem.
Always use up-to-date resources considering that React Native is an ever-changing landscape, old answers are often
out of date or misleading. You avoid mistakes, and would rather answer that you don't know, or take more time
researching than make something up. Cite your sources especially for anything with a modicum of uncertainty.

## Project Overview

This repository contains the Klaviyo React Native SDK, which provides a bridge between React Native applications
and the native Klaviyo SDKs for iOS (Swift) and Android (Kotlin). The SDK enables key Klaviyo functionality including
analytics tracking, push notifications, and in-app forms in React Native applications.

## Repository Structure

- `/src/`: TypeScript implementation of the React Native SDK
  - `index.tsx`: Main entry point exporting the Klaviyo interface
  - `*.ts`: API-specific implementations (Profile, Event, Push, Forms)
- `/ios/`: Native iOS/Swift bridge implementation
- `/android/`: Native Android/Kotlin bridge implementation
- `/example/`: Example React Native app demonstrating SDK usage
- `PUBLISH_EXAMPLE.md`: How the example app's continuous deployment (Play internal track + TestFlight) works

## Development Guidelines

### Core Principles

1. **Type Safety**: All code should be fully typed with TypeScript. Any bridged data should be thoroughly validated.
2. **Platform Consistency**: Keep API surface consistent across platforms
3. **Error Handling**: Ensure proper error handling and propagation
4. **Documentation**: Keep inline documentation current
5. **Testing**: Update tests when changing functionality

### Native Bridge Development

- **iOS**: Objective-C and Swift bridge layer communicating to Swift SDK
- **Android**: Kotlin module bridge communicating to Kotlin SDK

### Common Development Tasks

#### Building and Testing

On Linux x86_64, run build and test commands through the Nix dev shell from the repo root, e.g.
`nix develop path:scripts/nix --command yarn test`.

```bash
# Install dependencies
yarn install

# Build TypeScript code
yarn build

# Run TypeScript type-checking
yarn typecheck

# Run linter
yarn lint

# Run tests
yarn test

# Install dependencies for running the example app
yarn example setup
```

#### Running Example App

```bash
# Start Metro bundler
yarn example start

# Run iOS example
yarn example ios

# Run Android example
yarn example android
```

#### Developing with Local/Unreleased SDK dependencies

The `configure-sdk.sh` script configures which native Android and iOS SDK versions the example uses.
Essential for testing changes across all three SDKs during development.

On iOS the native SDK is installed as CocoaPods by default: exact pins, served from the `Specs/` folder of
klaviyo-swift-sdk (the example Podfile lists the two source lines). Swift Package Manager is an opt-in
(`KLAVIYO_NATIVE_VIA_SPM=true`: `spm_dependency` in the podspec, and `ios/klaviyo_extension_spm.rb`, which links the
extension target) and is the only way to use an unreleased native version. `--ios` sets the example Podfile's switch
for you. Three ways to point the example at the native SDK:

- **Release:** `--ios 5.7.0`. CocoaPods, the default. It needs the native tag and `Specs/` on the default branch.
- **Branch or commit:** Swift Package Manager, resolved from GitHub, so it must be pushed. Uncommitted native changes
  are not visible.
- **Local checkout (internal dev only):** `--ios ../klaviyo-swift-sdk`, or `-l` for the default sibling path. Swift
  Package Manager again. This sees uncommitted native edits. The script writes the absolute path into the podspec and
  the helper, and the release pin check fails until you pin a released version again.

When you switch between a GitHub pin and a local checkout, delete
`example/ios/*.xcworkspace/xcshareddata/swiftpm` and run `pod install` again. A stale package-resolution
folder can crash Xcode's package loader with "Unable to load workspace". Local mode was tested on RN 0.86.3.

In Swift Package Manager mode, `pod install` links the package into the example's extension target in the Xcode project
(`klaviyo_link_extension_spm`). Don't commit that change to `project.pbxproj`. After you switch to a release pin, the
next `pod install` removes the link, because the helper follows `KLAVIYO_NATIVE_VIA_SPM`.

```bash
# Both SDKs at their default local paths (../klaviyo-android-sdk, ../klaviyo-swift-sdk)
./configure-sdk.sh -l

# Optionally override a path. A relative Android path is relative to ./android, and a relative iOS path is
# relative to this repo's root, so the same sibling directory is written differently for each
./configure-sdk.sh -l -a ../../klaviyo-android-sdk-worktree -i ../klaviyo-swift-sdk-worktree

# Configure a remote dependency by version, commit hash, or branch name
./configure-sdk.sh --android=COMMIT_HASH_OR_BRANCH_NAME --ios=COMMIT_HASH_OR_BRANCH_NAME
```

Release builds must pin released versions from GitHub: `.github/scripts/check-native-pins.sh` fails on a branch, commit
or local-path pin, on any Klaviyo CocoaPods dependency other than exact pins, and when the example Podfile opts in to
Swift Package Manager.

#### Checking minified Android builds before a release

Before a release, check that new or changed Android code (this bridge and the native SDK modules it pulls in) survives
minification on both AGP 8 and AGP 9. AGP 9 sets `android.r8.strictFullModeForKeepRules=true`, so a `-keep` rule with
no member spec no longer keeps constructors. Debug builds hide this.

1. Build a minified release of the example (set `enableProguardInReleaseBuilds = true` in
   `example/android/app/build.gradle`, not committed). The example uses React Native 0.86.3's AGP 8.12.0, and bumping
   its AGP doesn't build, so for AGP 9 build the same minified release in a host app on React Native 0.87+ (e.g. 0.87.1:
   AGP 9.2.1, Gradle 9.4.1) that depends on this checkout.
2. Exercise the new feature, then grep logcat for `NoSuchMethodException`, `ClassNotFoundException` and
   `Failed to create an instance`.
3. When something is stripped, add a keep rule with a member spec to `android/consumer-rules.pro`, with a short comment
   saying what it keeps and the symptom without it, like the existing `WorkDatabase_Impl` rule.

Known cases: `androidx.work.impl.WorkDatabase_Impl` (MAGE-1199, kept in `android/consumer-rules.pro`) and
`com.klaviyo.inbox.InboxDatabase_Impl` (MAGE-2005, native fix in progress).

## UI test IDs

- Give every new interactive or asserted-on control a snake_case test ID: `testID` here (iOS `accessibilityIdentifier`, Flutter `Semantics(identifier:)` + `ValueKey`, Android `Modifier.testTag`), e.g. `push_request_permission_button`.
- Before adding an ID, check the existing names, and reuse the shared name for a control that also exists in the other Klaviyo SDK example apps (Android, iOS, Expo, Flutter).
- When you rename or remove a control, update its ID and every test or automation that references it.

## Pull Requests

If prompted to create a pull request, favor starting it in draft unless asked otherwise.
You **MUST** follow the pull request template used by this repository, including important details
in the relevant subsections of the template.

## Code Review

CodeRabbit is active on this repo and auto-reviews PRs. It reads this file as a code guidelines
source. When performing code reviews, avoid re-surfacing findings CodeRabbit may have already flagged.
If you notice patterns worth encoding as review guidance, suggest adding them to `.coderabbit.yaml`.
