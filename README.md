# klaviyo-react-native-sdk

[![Android](https://github.com/klaviyo/klaviyo-react-native-sdk/actions/workflows/android-ci.yml/badge.svg?branch=master&event=push)](https://github.com/klaviyo/klaviyo-react-native-sdk/actions/workflows/android-ci.yml)
[![iOS](https://github.com/klaviyo/klaviyo-react-native-sdk/actions/workflows/ios-ci.yml/badge.svg?branch=master&event=push)](https://github.com/klaviyo/klaviyo-react-native-sdk/actions/workflows/ios-ci.yml)

## Contents

- [klaviyo-react-native-sdk](#klaviyo-react-native-sdk)
  - [Introduction](#introduction)
  - [Klaviyo Expo Plugin](#klaviyo-expo-plugin)
  - [Requirements](#requirements)
    - [React Native](#react-native)
    - [Android](#android)
    - [iOS](#ios)
  - [Installation](#installation)
    - [Android](#android-1)
    - [iOS](#ios-1)
      - [Opt in to Swift Package Manager (early access)](#opt-in-to-swift-package-manager-early-access)
  - [Initialization](#initialization)
    - [React Native Initialization](#react-native-initialization)
    - [Native Initialization](#native-initialization)
  - [Identifying a Profile](#identifying-a-profile)
    - [Reset Profile](#reset-profile)
    - [Anonymous Tracking](#anonymous-tracking)
  - [Event Tracking](#event-tracking)
  - [Subscriptions](#subscriptions)
  - [Push Notifications](#push-notifications)
    - [Prerequisites](#prerequisites)
    - [Setup](#setup)
    - [Collecting Push Tokens](#collecting-push-tokens)
      - [React Native Token Collection](#react-native-token-collection)
      - [Native Token Collection](#native-token-collection)
    - [Receiving Push Notifications](#receiving-push-notifications)
      - [Android: Using React Native Firebase Messaging](#android-using-react-native-firebase-messaging)
    - [Rich Push](#rich-push)
    - [Push Action Buttons](#push-action-buttons)
    - [Badge Count](#badge-count)
    - [Tracking Open Events](#tracking-open-events)
    - [Deep Linking](#deep-linking)
    - [Silent Push Notifications](#silent-push-notifications)
    - [Custom Data](#custom-data)
  - [In-App Forms](#in-app-forms)
    - [Prerequisites](#prerequisites-1)
    - [Setup](#setup-1)
      - [In-App Forms Session Configuration](#in-app-forms-session-configuration)
    - [Unregistering from In-App Forms](#unregistering-from-in-app-forms)
    - [Personalized Forms Authentication](#personalized-forms-authentication)
      - [Provider requirements](#provider-requirements)
    - [Previewing Draft Forms on a Device](#previewing-draft-forms-on-a-device)
    - [Monitoring Form Lifecycle Events](#monitoring-form-lifecycle-events)

  - [Geofencing](#geofencing)
    - [Prerequisites](#prerequisites-2)
    - [Setup](#setup-2)
    - [Unregistering from Geofencing](#unregistering-from-geofencing)
  - [Mobile Inbox](#mobile-inbox)
    - [Prerequisites](#prerequisites-3)
    - [Module Configuration](#module-configuration-2)
    - [Setup](#setup-3)
    - [Fetching Messages](#fetching-messages)
    - [Updating Message State](#updating-message-state)
    - [Observing Changes](#observing-changes)
    - [Tracking Clicks](#tracking-clicks)
  - [SDK Logging](#sdk-logging)
  - [Troubleshooting](#troubleshooting)
  - [Contributing](#contributing)
  - [License](#license)
  - [Code Documentation](#code-documentation)

## Introduction

The Klaviyo React Native SDK allows developers to incorporate Klaviyo analytics and push notification functionality in
their React Native applications for Android and iOS. It is a Typescript wrapper (native module bridge) around the native
Klaviyo iOS and Android SDKs. For more information on the native SDKs, please see the
[iOS](https://github.com/klaviyo/klaviyo-swift-sdk) and [Android](https://github.com/klaviyo/klaviyo-android-sdk).
repositories. This repo also contains a basic [React Native sample app](./example) to assist your integration.

The SDK assists in identifying users and tracking user events via the latest [Klaviyo Client APIs](https://developers.klaviyo.com/en/reference/api_overview).
To reduce performance overhead, API requests are queued and sent in batches. The queue is persisted to local storage
so that data is not lost if the device is offline or the app is terminated.

Once integrated, your marketing team will be able to better understand your app users' needs and send them timely
push notifications via FCM (Firebase Cloud Messaging) and APNs (Apple Push Notification Service).

## Klaviyo Expo Plugin

If you have an Expo app, you can install our plugin to integrate the React Native SDK into your app.
See the [Klaviyo Expo Plugin](https://github.com/klaviyo/klaviyo-expo-plugin) for more details.

## Requirements

This SDK was developed and tested against React Native 0.86, as a new-architecture-compatible native module.

### React Native

We support React Native **0.76+**.

On iOS, React Native 0.76 to 0.82 do not build on the latest Xcode due to a React Native issue. Use an older Xcode or
React Native 0.83+.

### Android

- `minSdkVersion` of `23+`
- `compileSdkVersion` of `35+`

### iOS

- Minimum Deployment Target `13.0+`

## Installation

The Klaviyo React Native SDK is available via [NPM](http://npmjs.com). To add it to your project,
run the following from your project's root directory:

```sh
# Using npm
npm install klaviyo-react-native-sdk

# Using yarn
yarn add klaviyo-react-native-sdk
```

### Example App

The [example app](./example) is a reference integration demonstrating SDK setup and
exercising the public API surface. See [`example/README.md`](./example/README.md) for
setup instructions, Firebase configuration, and a walkthrough of the demonstrated features.

### Android

Android installation requirements may vary depending upon your project configuration and other dependencies.
The Klaviyo React Native SDK's `build.gradle` file exposes transitive dependencies upon the Klaviyo Android SDK,
so you can import Android Klaviyo SDK references from your Kotlin/Java files without modifying your gradle configuration.

There are no additional installation requirements on React Native 0.76+.
See [Android Troubleshooting](Troubleshooting.md#android-troubleshooting) for possible exceptions.

### iOS

CocoaPods trunk is read-only, so native Klaviyo iOS SDK releases after 5.6.0 are not published there. They are served
from the `Specs/` folder of the [klaviyo-swift-sdk](https://github.com/klaviyo/klaviyo-swift-sdk) repository, which
CocoaPods can use as a source, until the May 2027 release. After that, new native releases ship only through Swift
Package Manager, and this SDK will switch to it in its next major version.

1. Add these two lines at the top of `ios/Podfile`, above any `target`:

   ```ruby
   source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'
   source 'https://cdn.cocoapods.org/'
   ```

   Keep both lines. Declaring a `source` turns off CocoaPods' default trunk source, so the second line keeps it for
   your other pods.

2. If you have a notification service extension (for rich push or badge counts), give its Podfile target the pod at
   the native version this SDK uses. Read the version from `klaviyo_swift_version` in
   `node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec`:

   ```ruby
   target 'YourNotificationServiceExtension' do
     pod 'KlaviyoSwiftExtension', 'X.Y.Z' # the version from the podspec
   end
   ```

   Left unversioned, the pod resolves to the newest version in the source, so it may drift ahead of this SDK's version
   in later releases. The example app's Podfile (`example/ios/Podfile`) shows the extension pod pinned this way.

3. After installing the npm package, run the following command in the `ios` directory of your React Native project.
   Install [Cocoapods](https://cocoapods.org/) if you have not already.

   ```sh
   pod install
   ```

   If your project is already locked to an earlier native version, run `pod update` with only the Klaviyo pods your
   Podfile uses instead, for example `pod update KlaviyoCore KlaviyoSwift`.

If you skip step 1, `pod install` fails with `None of your spec sources contain a spec satisfying the dependency:
KlaviyoSwift`. `pod repo update` does not fix it. See [Troubleshooting](Troubleshooting.md#cocoapods-installation-issues).

#### Opt in to Swift Package Manager (early access)

Swift Package Manager becomes this SDK's default way to install the native SDK in its next major version. You can opt
in now. The podspec then links the native SDK through `spm_dependency`, so you do not need the two `source` lines, and
Xcode resolves the package from GitHub. It needs React Native 0.76+ (`spm_dependency` arrives in 0.75), with
`use_frameworks!` set to static or dynamic linkage. Expo apps cannot opt in yet.

1. Add this line at the top of `ios/Podfile`:

   ```ruby
   ENV['KLAVIYO_NATIVE_VIA_SPM'] = 'true'
   ```

2. Remove any `pod 'KlaviyoSwift'`, `pod 'KlaviyoForms'`, `pod 'KlaviyoLocation'` or `pod 'KlaviyoCore'` lines you added
   yourself. Leaving them adds a second copy and fails the build with "Redefinition of module".
3. If you have a notification service extension, remove `pod 'KlaviyoSwiftExtension'` (and `pod 'KlaviyoInboxExtension'`,
   if you use Mobile Inbox) from its Podfile target and link the package into the extension with one of the two options below. This SDK links the native SDK into your **app
   target** for you, but it cannot reach your **extension target**: an extension is a separate target in your Xcode
   project, and only the targets you list get dependencies.
4. Run `pod install`. `import KlaviyoSwift` works in your app target as usual.

**Extension option 1: Podfile helper (recommended).** Add two lines to your Podfile. The helper does the Xcode steps in
option 2 for you each time you run `pod install`:

```ruby
# At the top of ios/Podfile
require_relative '../node_modules/klaviyo-react-native-sdk/ios/klaviyo_extension_spm'

# Inside your existing post_install block
post_install do |installer|
  # ... your existing post_install code ...
  klaviyo_link_extension_spm(installer, 'YourNotificationServiceExtension')
end
```

Replace `YourNotificationServiceExtension` with the exact name of the extension target in Xcode. The helper raises an
error naming the target if it can't find it. It uses the same native SDK version as this SDK, so you don't set a
version, and running it again does not add duplicates. Call it without a condition: it follows
`KLAVIYO_NATIVE_VIA_SPM`, linking the package when the opt-in is on and removing its link when it is off. With
[Mobile Inbox](#mobile-inbox) on (`ENV['KLAVIYO_INCLUDE_INBOX'] = 'true'`) it also links `KlaviyoInboxExtension`, which
captures each push for the inbox, and it removes that link when Inbox is turned off.

**Extension option 2: add the package in Xcode yourself.**

1. Find the native SDK version this SDK uses: open
   `node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec` and read `klaviyo_swift_version`.
2. Open your project's `.xcworkspace` in Xcode.
3. Select your app's project in the navigator, then select the project (not a target) in the editor, and open the
   **Package Dependencies** tab.
4. Click **+** and enter `https://github.com/klaviyo/klaviyo-swift-sdk.git` in the search field.
5. Set **Dependency Rule** to **Exact Version** and enter the version from step 1. Click **Add Package**.
6. In the product list, set **Add to Target** to your extension target for `KlaviyoSwiftExtension`, and for
   `KlaviyoInboxExtension` if you use Mobile Inbox. Leave the other products set to **None**, because the app target
   already gets them from this SDK.
7. Click **Add Package**.

Use the exact version from step 1. If the version you add differs from the one this SDK uses, Xcode can't resolve both
and reports a package dependency conflict. Update it whenever you upgrade this SDK.

Then write the extension's `NotificationService` class as described in the
[Swift SDK instructions](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#installation).

What to know:

- Do not link the package and keep `pod 'KlaviyoSwiftExtension'` in the extension's Podfile target. That links the
  native SDK twice and fails with duplicate symbol errors. Pod install prints a warning if the pod is still there.
- Only this opt-in can use a branch or commit of the native SDK, which is for internal development.
- To go back to the CocoaPods default: remove the `ENV['KLAVIYO_NATIVE_VIA_SPM']` line (or set it to `'false'`), add
  the extension's `pod 'KlaviyoSwiftExtension'` line back (and `pod 'KlaviyoInboxExtension'` if you use Mobile Inbox), then follow the CocoaPods steps above and run
  `pod install`. If you use the Podfile helper, leave the `klaviyo_link_extension_spm` call in place for that run: with
  the opt-in off it removes the package link it added to your extension target. If you added the package in Xcode
  yourself (option 2), remove it there, because nothing else does: select the project, open **Package Dependencies**,
  and remove `klaviyo-swift-sdk`. Otherwise the extension links the native SDK twice and fails with duplicate symbols.

## Initialization

The SDK must be initialized with the short alphanumeric [public API key](https://help.klaviyo.com/hc/en-us/articles/115005062267#difference-between-public-and-private-api-keys1)
for your Klaviyo account, also known as your Site ID.

Initialize _must_ be called prior to invoking any other SDK methods so that Klaviyo SDK can track profiles, events and
push tokens toward the correct Klaviyo account. Any SDK operations invoked before initialize will be dropped,
and result in a logged error.

You can call `initialize` from your app's React Native layer or from the platform-specific native code.
This decision is dependent on your app's architecture. It is not required to initialize the SDK in both places!
Note: It is safe to re-initialize, e.g. if your app needs to switch between more than one Klaviyo account.

### React Native Initialization

Below is an example of how to initialize the SDK from your React Native code:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';
Klaviyo.initialize('YOUR_KLAVIYO_PUBLIC_API_KEY');
```

### Native Initialization

Follow the native SDK instructions for initialization, and refer to the
[example app](./example) in this repository for guidance:

- [Android SDK instructions](https://github.com/klaviyo/klaviyo-android-sdk#Initialization), and
  [example app `MainApplication.kt`](./example/android/app/src/main/java/com/klaviyoreactnativesdkexample/MainApplication.kt#L39)
- [iOS SDK instructions](https://github.com/klaviyo/klaviyo-swift-sdk#Initialization), and
  [example app `AppDelegate.mm`](./example/ios/KlaviyoReactNativeSdkExample/AppDelegate.mm#L14)

## Identifying a Profile

The SDK provides methods to identify profiles via the
[Create Client Profile API](https://developers.klaviyo.com/en/reference/create_client_profile).
A profile can be identified by any combination of the following:

- External ID: A unique identifier used by customers to associate Klaviyo profiles with profiles in an external system,
  such as a point-of-sale system. Format varies based on the external system.
- Individual's email address
- Individual's phone number in [E.164 format](https://help.klaviyo.com/hc/en-us/articles/360046055671#h_01HE5ZYJEAHZKY6WZW7BAD36BG)

Identifiers are persisted to local storage on each platform so that the SDK can keep track of the current profile.

Profile attributes can be set all at once:

```typescript
import { Klaviyo, Profile } from 'klaviyo-react-native-sdk';

const profile: Profile = {
  email: 'kermit@klaviyo-demo.com',
  phoneNumber: '+15555555555',
  externalId: '12345',
  firstName: 'Kermit',
  lastName: 'The Frog',
  title: 'CEO',
  organization: 'Muppets, Inc.',
  location: {
    address1: '666 Fake St.',
    address2: 'Apt 123',
    city: 'Cityville',
    country: 'Countryland',
    region: 'Regionville',
    zip: '11111',
  },
};
Klaviyo.setProfile(profile);
```

or individually:

```typescript
import { ProfileProperty, Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.setEmail('kermit@klaviyo-demo.com');
Klaviyo.setPhone('+15555555555');
Klaviyo.setExternalId('12345');
Klaviyo.setProfileAttribute(ProfileProperty.FIRST_NAME, 'Kermit');
```

Either way, the native SDKs will group and batch API calls to improve performance.

### Reset Profile

Call `Klaviyo.resetProfile()` when a user logs out or before switching users on a shared device.
This clears the current profile identifiers and, if the [Mobile Inbox](#mobile-inbox) module is included,
clears the on-device inbox for every company. Use `Klaviyo.setProfile(profile)` to update or replace
identifiers. If your app provides JWTs for [Personalized Forms Authentication](#personalized-forms-authentication),
resetting or replacing the profile invalidates the cached JWT. The SDK requests a fresh token when needed
for an identified profile.

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.resetProfile();
```

### Anonymous Tracking

Klaviyo will track unidentified users with an autogenerated ID whenever a push token is set or an event is created.
That way, you can collect push tokens and track events prior to collecting profile identifiers such as email or
phone number. When an identifier is provided, Klaviyo will merge the anonymous user with an identified user.

## Event Tracking

The SDK also provides tools for tracking analytics events via the
[Create Client Event API](https://developers.klaviyo.com/en/reference/create_client_event).
A list of common Klaviyo-defined event metrics is provided in [`MetricName`](https://github.com/klaviyo/klaviyo-react-native-sdk/blob/master/src/Event.ts),
or you can just provide a string for a custom event name.

Below is an example using one of the Klaviyo-defined event names:

```typescript
import { Event, Klaviyo, EventName } from 'klaviyo-react-native-sdk';

const event: Event = {
  name: EventName.STARTED_CHECKOUT_METRIC,
  value: 99,
  properties: { products: ['SKU1', 'SKU2'] },
};

Klaviyo.createEvent(event);
```

To record which currency `value` is in, set `valueCurrency` to an ISO 4217 code such as `'USD'`.

You can also create an event by providing a string for the event name as follows:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.createEvent({
  name: 'My Custom Event',
});
```

## Subscriptions

Subscribe the current profile to a Klaviyo list and record its consent via the
[Create Client Subscription API](https://developers.klaviyo.com/en/reference/create_client_subscription).

Set the profile's email and/or phone number **before** subscribing — a request whose channel has no
matching identifier on the profile is dropped with a warning from the native SDK.

Push subscriptions are not created through this API. See [Push Notifications](#push-notifications).

```typescript
import {
  Klaviyo,
  EmailConsent,
  MessagingConsent,
} from 'klaviyo-react-native-sdk';

// Request specific consent per channel
Klaviyo.createSubscription({
  listId: 'ABC123',
  channels: {
    email: [EmailConsent.Marketing, EmailConsent.OpenTracking],
    sms: [MessagingConsent.Marketing],
  },
});
```

```typescript
// Attach a signup source label, stored as the consent record's $source
Klaviyo.createSubscription({
  listId: 'ABC123',
  channels: {
    sms: [MessagingConsent.Marketing],
    whatsapp: [MessagingConsent.Transactional],
  },
  customSource: 'Checkout screen',
});
```

```typescript
import { Klaviyo, allAvailableMarketing } from 'klaviyo-react-native-sdk';

// Request marketing consent on every channel the profile has an identifier for
Klaviyo.createSubscription(allAvailableMarketing('ABC123'));
```

Each channel accepts only the consent types the API supports for it: email takes `Marketing` and
`OpenTracking`, while SMS and WhatsApp take `Marketing` and `Transactional`. Omitting a channel
leaves it untouched.

`channels` is required so that granting marketing consent on every identified channel is always an
explicit choice. Use `allAvailableMarketing(...)` as above, or import `ALL_AVAILABLE_MARKETING` and
set `channels: ALL_AVAILABLE_MARKETING` directly.

## Push Notifications

### Prerequisites

Integrating push notifications is highly platform-specific. Begin by thoroughly reviewing the setup
instructions for Push Notifications in the README from each native Klaviyo SDK:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Push-Notifications)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Push-Notifications)

### Setup

Refer to the following README sections on push setup:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Setup)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Setup)

### Collecting Push Tokens

Push tokens can be collected either from your app's react native code or in the native code.
Below sections discuss both approaches, and you are free to pick one that best suits your app's architecture.
Note that doing this in one location is sufficient.

#### Automatic Token Forwarding (Platform Defaults)

Before choosing an approach, note that the underlying native SDKs handle automatic push-token
forwarding differently by default:

- **Android — reactive forwarding by default, proactive fetch opt-in.** The native Android SDK
  auto-registers its `KlaviyoPushService` (a `FirebaseMessagingService`) via manifest merge, so it
  forwards a token to Klaviyo whenever FCM delivers one, without any React Native code. You do not
  need to collect the token yourself on Android — though doing so is harmless: the native SDK only
  sends a request when the complete push request state has changed. If your app also uses
  `@react-native-firebase/messaging`, declare `KlaviyoPushService` in your app manifest so this keeps
  working; see [Android: Using React Native Firebase
  Messaging](#android-using-react-native-firebase-messaging).
- **iOS — opt-in (off by default).** iOS token forwarding relies on app-delegate method swizzling,
  which is more invasive, so the native iOS SDK does not enable it implicitly. By default you set the
  APNs token manually, as shown below. Automatic forwarding on iOS is opt-in via `Info.plist` — see
  the native [iOS README](https://github.com/klaviyo/klaviyo-swift-sdk#Push-Notifications).

On Android, `com.klaviyo.push.automatic_push_token_forwarding` is three-valued, because leaving it
unset is different from setting it to `false`:

| Value                 | Behavior                                                                                                                                                                                                             |
| --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **not set** (default) | Forwards a token whenever FCM delivers one to `KlaviyoPushService`. On React Native, `Klaviyo.initialize()` runs from JS after `Application.onCreate`, so a token FCM delivers before that call is silently dropped. |
| **`true`**            | Additionally fetches and registers the current token at `Klaviyo.initialize()` and on each foreground.                                                                                                               |
| **`false`**           | No automatic forwarding at all — a complete opt-out.                                                                                                                                                                 |

Each platform has its own key — `klaviyo_automatic_push_token_forwarding` in the iOS `Info.plist` and
`com.klaviyo.push.automatic_push_token_forwarding` in the Android manifest — with the same meaning
(`false` = no automatic collection) but different defaults, for these platform-specific reasons.
Manual token collection (documented below) remains the recommended baseline and works on both
platforms — automatic forwarding is additive, not a replacement.

To **opt out** of automatic forwarding on Android, add the following `meta-data` to the
`<application>` element of your app's `AndroidManifest.xml` (which your app owns), then register the
token yourself via `Klaviyo.setPushToken(...)`:

```xml
<meta-data
    android:name="com.klaviyo.push.automatic_push_token_forwarding"
    android:value="false" />
```

On Android this is the complete opt-out — with it set, the native SDK never auto-collects the token,
though any token already registered remains until you replace it. iOS has nothing to opt out of:
automatic forwarding is off unless you opt in via `Info.plist`. For full details, see the native
[Android](https://github.com/klaviyo/klaviyo-android-sdk#Push-Notifications) and
[iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Push-Notifications) push documentation.

#### React Native Token Collection

In order to collect the APNs push token in your React Native code you need to:

1. Import a library such as [`@react-native-firebase/messaging`](https://www.npmjs.com/package/@react-native-firebase/messaging)
   to your react native project. The below instructions are specific for `@react-native-firebase/messaging` library.
2. Import Firebase iOS SDK to your iOS project. Setup instructions can be found [here](https://firebase.google.com/docs/ios/setup).
3. In order for the `UNUserNotificationCenter` delegate methods to be called in `AppDelegate`, method swizzling must be
   disabled for the Firebase SDK. For more information on this, please refer to the [Firebase documentation](https://firebase.google.com/docs/cloud-messaging/ios/client).
   Disable method swizzling by adding the following to your `Info.plist`:
   ```xml
   <key>FirebaseAppDelegateProxyEnabled</key>
   <false/>
   ```
4. In `application:didRegisterForRemoteNotificationsWithDeviceToken:` method in your `AppDelegate.m` file, you can add the following code to set the push token to the firebase SDK:
   ```objective-c
   // since we disbaled swizzling, we have to manually set this
   FIRMessaging.messaging.APNSToken = deviceToken;
   ```
5. Finally, in your React Native code, you can collect & set the push token as follows:

   ```typescript
   import messaging from '@react-native-firebase/messaging';
   import { Klaviyo } from 'klaviyo-react-native-sdk';
   import { Platform } from 'react-native';

   const fetchAndSetPushToken = async () => {
     try {
       let deviceToken: string | null = null;
       if (Platform.OS === 'android') {
         // For Android, Klaviyo requires the FCM token
         deviceToken = await messaging().getToken();
         console.log('FCM Token:', deviceToken);
       } else if (Platform.OS === 'ios') {
         // For iOS, Klaviyo requires the APNs token
         deviceToken = await messaging().getAPNSToken();
         console.log('APNs Token:', deviceToken);
       }

       if (deviceToken != null && deviceToken.length > 0) {
         Klaviyo.setPushToken(deviceToken!);
       }
     } catch (error) {
       console.error('Error in fetchAndSetPushToken:', error);
     }
   };
   ```

For Android token collection, there isn't any additional setup required on the native side. The above code should work as is.

#### Native Token Collection

Follow the platform-specific instructions below:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Collecting-Push-Tokens)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Collecting-Push-Tokens)

#### Notification Permission

Requesting user permission to display notifications can be managed from the React Native code, or from platform-specific
native code. Note that either of these approaches is sufficient to inform the Klaviyo SDK of the permission change.

1. **React Native Notification Permission**:
   You can leverage a third party library that provides cross-platform permissions APIs like firebase [`react-native-firebase/messaging`](https://www.npmjs.com/package/@react-native-firebase/messaging).
   If you opt for a cross-platform permission solution, call the Klaviyo React Native SDK's `setToken` method to refresh
   the token's enablement status.

   Below is an example of how to use `@react-native-firebase/messaging` to request permission and set the token:

   ```typescript
   import messaging from '@react-native-firebase/messaging';

   const requestUserPermission = async () => {
     let isAuthorized = false;

     if (Platform.OS === 'android') {
       const androidAuthStatus = await PermissionsAndroid.request(
         PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS
       );
       isAuthorized = androidAuthStatus === 'granted';
     } else if (Platform.OS === 'ios') {
       const iOsAuthStatus = await messaging().requestPermission();
       isAuthorized =
         iOsAuthStatus === messaging.AuthorizationStatus.AUTHORIZED ||
         iOsAuthStatus === messaging.AuthorizationStatus.PROVISIONAL;
     }

     // refer the `fetchAndSetPushToken` method from the previous section for how to get and set the push token

     if (isAuthorized) {
       console.log('User has notification permissions enabled.');
     } else {
       console.log('User has notification permissions disabled');
     }
   };
   ```

2. **Native Notification Permission**:
   Follow instructions from our native SDK documentation to request permission from native code:
   - [Android](https://github.com/klaviyo/klaviyo-android-sdk#collecting-push-tokens)
   - [iOS](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#request-push-notification-permission)

   If you requested permission using native code then continue using Klaviyo's native platform SDKs `setToken`
   method to inform the SDK of permission change.

### Receiving Push Notifications

You can send test notifications to a specific token using the
[push notification preview](https://help.klaviyo.com/hc/en-us/articles/18011985278875)
feature in order to test your integration.

#### Android: Using React Native Firebase Messaging

FCM delivers each `com.google.firebase.MESSAGING_EVENT` to exactly one `FirebaseMessagingService`.
`@react-native-firebase/messaging` registers its own service, and it wins over the `KlaviyoPushService`
that the native SDK contributes. Without a change, Klaviyo push notifications are never displayed and
no error is logged.

Declare `KlaviyoPushService` in your app's `android/app/src/main/AndroidManifest.xml`, inside
`<application>`. Your app's own manifest is merged ahead of every library manifest, so this
declaration is the one FCM picks:

```xml
<service
    android:name="com.klaviyo.pushFcm.KlaviyoPushService"
    android:exported="false">
    <intent-filter>
        <action android:name="com.google.firebase.MESSAGING_EVENT" />
    </intent-filter>
</service>
```

If you subclass `KlaviyoPushService`, put your subclass's class name in `android:name` instead; see
the [Android SDK's Advanced Setup](https://github.com/klaviyo/klaviyo-android-sdk#advanced-setup) for
subclassing and custom handling.

RN Firebase keeps receiving messages with this in place. It handles incoming messages in its own
`BroadcastReceiver`, not in its service, so `messaging().onMessage` and
`messaging().setBackgroundMessageHandler` still fire.

#### Rich Push

[Rich Push](https://help.klaviyo.com/hc/en-us/articles/16917302437275) is the ability to add images (and video for iOS) to
push notification messages. On iOS, you will need to implement an extension service to attach media to notifications.
No additional setup is needed to support rich push on Android.

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Rich-Push)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Rich-Push)

#### Push Action Buttons

[Push Action Buttons](https://help.klaviyo.com/hc/en-us/article/46285872166683) provide the ability to add clickable buttons to
push notification messages. These buttons can show custom text, and, when clicked, deep link or open your app.
A notification can include up to 3 buttons. No additional SDK setup is required.

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#push-action-buttons)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#push-action-buttons)

#### Badge Count

Klaviyo supports setting or incrementing the badge count on iOS when you send a push notification.
To enable this functionality, you will need to implement a notification service extension and app group
as detailed in the [Swift SDK installation instructions](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#installation).
See the [badge count documentation](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#badge-count) for more details and the example app for reference.
Android automatically handles badge counts, and no additional setup is needed.

#### Tracking Open Events

Klaviyo tracks push opens events with a specially formatted event `Opened Push` that includes message tracking
parameters in the event properties. To track push opens, you will need to follow platform-specific instructions.
Currently, tracking push open events must be done from the native code due to platform differences that prevent
us from bridging this functionality into the React Native SDK code.

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Tracking-Open-Events)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Tracking-Open-Events)

As an alternative to the handler-based setup in those guides, the native SDKs pinned by v2.5.0 offer
an **opt-in automatic push-open tracking mode**, declared in your native configuration rather than
written in code: `klaviyo_automatic_push_open_tracking` in the iOS `Info.plist` and
`com.klaviyo.push.automatic_push_open_tracking` in the Android manifest. It is off by default, and is
independent of automatic token forwarding — you can enable either, both, or neither. See the
platform guides above for how each mode works and what it changes.

> Note: If you initialize Klaviyo from React Native code, be aware that on both platforms the timing of when
> an `Opened Push` event gets triggered can sometimes occur before your React Native code to initialize our SDK
> can execute. To mitigate this, our SDK holds the request in memory until initialization occurs.

#### Deep Linking

Klaviyo [Deep Links](https://help.klaviyo.com/hc/en-us/articles/14750403974043) allow you to navigate to a particular page within your app in response to the user opening a push notification, tapping on a link in an In-App Form, or by tapping on a Universal Link (aka Verified App Link on Android) from outside of the app. The Klaviyo Android SDK supports deep linking via custom URI schemes or Universal Links.

##### Setup

Familiarize yourself with the [React Native Linking Guide](https://reactnative.dev/docs/linking), then follow
the platform-specific instructions for configuring both custom URL schemes and universal links:

- [iOS Deep Linking Setup](https://github.com/klaviyo/klaviyo-swift-sdk#deep-linking) - Configure custom URL schemes, Associated Domains for Universal Links, and implement the appropriate delegate methods in your AppDelegate
- [Android Deep Linking Setup](https://github.com/klaviyo/klaviyo-android-sdk#deep-linking) - Configure intent filters for both custom schemes and App Links in your AndroidManifest.xml

##### React Native Code

In your React Native code, use the `Linking` API to handle both deep links and universal links. The example below
shows how to integrate with Klaviyo's universal tracking link handling:

```typescript
import { useEffect } from 'react';
import { Linking } from 'react-native';
import { Klaviyo } from 'klaviyo-react-native-sdk';

export default function App() {
  useEffect(() => {
    const handleUrl = (url: string) => {
      // Check if this is a Klaviyo universal tracking link
      if (Klaviyo.handleUniversalTrackingLink(url)) {
        // Klaviyo SDK is handling the tracking link
        console.log('Klaviyo tracking link:', url);
        return;
      }

      // Handle other deep links in your app (both custom schemes and universal links)
      console.log('Navigate to:', url);
      // Add your navigation logic here
    };

    // Handle the initial URL if the app was opened with a link
    Linking.getInitialURL().then((url) => {
      if (url) {
        handleUrl(url);
      }
    });

    // Listen for deep link events while the app is running
    const subscription = Linking.addEventListener('url', ({ url }) => {
      handleUrl(url);
    });

    return () => {
      subscription.remove();
    };
  }, []);

  // Rest of your app code
}
```

The `Klaviyo.handleUniversalTrackingLink()` method will:

- Validate that the URL is a Klaviyo tracking link (format: `https://domain/u/...`)
- Track the click event
- Resolve the tracking link to its destination URL
- Return `true` if it handled the link, `false` otherwise

If the link is not a Klaviyo tracking link, you should handle it as a regular deep link in your app.

#### Silent Push Notifications

Silent push notifications (also known as background pushes) allow your app to receive payloads from Klaviyo without displaying a visible alert to the user. These are typically used to trigger background behavior, such as displaying content, personalizing the app interface, or downloading new information from a server. To receive silent push notifications, follow the platform-specific instructions below:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Silent-Push-Notifications)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Silent-Push-Notifications)

#### Custom Data

Klaviyo messages can also include key-value pairs (custom data) for both standard and silent push notifications. To receive custom data, follow the platform-specific instructions below:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#Custom-Data)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#Custom-Data)

## In-App Forms

[In-App Forms](https://help.klaviyo.com/hc/en-us/articles/34567685177883) are messages displayed to mobile app users while they are actively using an app. You can create new In-App Forms in a drag-and-drop editor in the Sign-Up Forms tab in Klaviyo. Follow the instructions in this section to integrate forms with your app. The SDK will display forms according to their targeting and behavior settings and collect delivery and engagement analytics automatically.

In-App Forms supports advanced targeting and segmentation. In your Klaviyo account, you can configure forms to target or exclude specific segments of profiles and configure event-based triggers and delays. See the table below to understand available features by SDK version.

### Prerequisites

- Import the Klaviyo module
- We strongly recommend using the latest version of the SDK to ensure compatibility with the latest In-App Forms features. The minimum SDK version supporting In-App Forms is 1.2.0, and a feature matrix is provided below. Forms that leverage unsupported features will not appear in your app until you update to a version that supports those features.
- Please read the [migration guide](MIGRATION_GUIDE.md) if you are upgrading from 1.2.0 to understanding changes to In-App Forms behavior.

| Feature            | Minimum SDK Version |
| ------------------ | ------------------- |
| Basic In-App Forms | 1.2.0+              |
| Time Delay         | 2.0.0               |
| Audience Targeting | 2.0.0               |
| Event Triggers     | 2.1.0               |

### Module Configuration

The In-App Forms module is included by default. If you need to reduce your app's binary size and are not using In-App Forms, you can exclude it:

**iOS** — In your `Podfile`, before the `target` block:

```ruby
ENV['KLAVIYO_INCLUDE_FORMS'] = 'false'
```

Then run `pod install`.

**Android** — In your app's `gradle.properties`:

```properties
klaviyoIncludeForms=false
```

If the module is excluded, calls to `registerForInAppForms()` and `unregisterFromInAppForms()` will log an error and no-op.

### Setup

To configure your app to display In-App Forms, call `Klaviyo.registerForInAppForms()` after initializing the SDK with your public API key. Once registered, the SDK may launch an overlay view at any time to present a form according to its targeting and behavior settings configured in your Klaviyo account.

For the best user experience, we recommend registering after any splash screen or loading animations have completed. Depending on your app's architecture, this might be in a particular Screen's useEffect.

```
import { Klaviyo } from "klaviyo-react-native-sdk";
...

// call this any time after initializing your public API key
Klaviyo.registerForInAppForms();
```

#### In-App Forms Session Configuration

A "session" is considered to be a logical unit of user engagement with the app, defined as a series of foreground interactions that occur within a continuous or near-continuous time window. This is an important concept for In-App Forms, as we want to ensure that a user will not see a form multiple times within a single session.

A session will time out after a specified period of inactivity. When a user launches the app, if the time between the previous interaction with the app and the current one exceeds the specified timeout, we will consider this a new session.

This timeout has a default value of 3600 seconds (1 hour), but it can be customized. To do so, pass an `FormConfiguration` object to the `registerForInAppForms()` method. For example, to set a session timeout of 30 minutes:

```
import { Klaviyo } from "klaviyo-react-native-sdk";

let config: FormConfiguration = { sessionTimeoutDuration: 1800 }
Klaviyo.registerForInAppForms(config);
```

### Unregistering from In-App Forms

If at any point you need to prevent the SDK from displaying In-App Forms, e.g. when the user logs out, you may call:

```
import { Klaviyo } from "klaviyo-react-native-sdk";

Klaviyo.unregisterFromInAppForms(config);
```

Note that after unregistering, the next call to `registerForInAppForms()` will be considered a new session by the SDK.

### Personalized Forms Authentication

> **Note:** Personalized Forms authentication requires native Android SDK `4.6.0` and iOS SDK `5.5.0` or later, and must be enabled for your Klaviyo account.

Personalized In-App Forms show content from the signed-in user's Klaviyo profile. Your app proves who the user is with a JSON Web Token (JWT).

Set up an authenticated endpoint on your backend that mints a fresh JWT for the signed-in user. Keep the signing credentials on your server. The JWT must carry valid `iat` and `exp` claims and the user's matching `email` claim. Keep the SDK's profile identifiers in sync with the signed-in user (see [Identifying a Profile](#identifying-a-profile)).

After initializing the SDK, register a provider that fetches a token from your backend:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.registerAuthTokenProvider(async () => {
  // Replace with your own call. Apply a timeout to the request.
  return await authService.fetchKlaviyoJWT();
});
```

Register the provider once and keep it registered across profile changes. Read the current signed-in user on every invocation and fetch a fresh JWT each time; do not cache tokens in the provider. The native SDK manages token caching and refresh.

On logout, clear the SDK profile:

```typescript
Klaviyo.resetProfile();
```

A form that is already open keeps its token until it expires, whether you call `resetProfile()` or `unregisterAuthTokenProvider()`. `unregisterAuthTokenProvider()` turns personalization off. It is not a logout.

#### Provider requirements

The provider has type `() => Promise<string>`. Your code must:

- **Resolve or reject exactly once.** Resolve with the JWT or reject with an error for each call to the provider. The SDK calls the provider whenever it needs a fresh token.
- **Report errors by rejecting.** Throw from your async provider instead of returning an empty or placeholder token.
- **Bound your own work.** Apply a timeout to every network call. The SDK does not time out your provider or abort a JavaScript provider call that is already running. A provider that never settles blocks later token fetches until you register, unregister, or reset the profile.
- **Fail fast.** If you cannot produce a token, for example when no user is signed in, throw instead of waiting or retrying.
- **Preserve connectivity failures.** The bridge recognizes React Native `fetch` failures (`TypeError: Network request failed`) and `AbortError` so the native SDK can retry after reconnect. Rethrow the original error. For other HTTP clients, mark connectivity errors with `isConnectivityError: true`:

  ```typescript
  throw Object.assign(new Error('offline'), { isConnectivityError: true });
  ```

  An explicit `isConnectivityError: false` opts out of connectivity classification, even for an `AbortError` or a recognized `fetch` network failure.

For platform details, see the native [Android](https://github.com/klaviyo/klaviyo-android-sdk#personalized-forms-authentication) and [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#personalized-forms-authentication) guides.

### Previewing Draft Forms on a Device

> Previewing draft forms, by push or by preview link, is available in SDK version 2.8.0 and higher.

There are two ways to preview a draft form in your app. Push is the preferred one.

Push: in the form editor, choose **Preview on device** > **Send push** and send it to a saved test device. Tap the notification and the draft form opens in your app. A push preview needs only the standard Klaviyo push setup (see [Push Notifications](#push-notifications)). The native SDK handles the tap, so your app needs no preview code.

Preview link or token: the **Preview on device** dialog also gives you a short-lived preview token, a QR code, and a preview link for the draft form. To start a preview from a pasted token, call `startFormsPreview`, and call `endFormsPreview` to return to published forms. Starting or ending a preview restarts in-app forms, like unregistering and registering again. If you haven't called `registerForInAppForms` yet, the preview starts when you do.

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.startFormsPreview(token); // start a draft preview
Klaviyo.endFormsPreview(); // back to published forms
```

The preview link is a deep link into your app with a `klaviyo-forms-preview` query parameter. Pass deep links to `handleFormsPreviewLink` before your own routing: when the In-App Forms module is included, it starts a preview session and resolves `true` for a preview link, and resolves `false`, changing nothing, for every other link. It never rejects, so it is safe to call before `initialize` for cold-start links.

```typescript
import { Linking } from 'react-native';
import { Klaviyo } from 'klaviyo-react-native-sdk';

const handleUrl = async (url: string) => {
  if (await Klaviyo.handleFormsPreviewLink(url)) return;
  // Your own deep link handling
};

Linking.getInitialURL().then((url) => url && handleUrl(url));
Linking.addEventListener('url', ({ url }) => handleUrl(url));
```

Both work before or after `registerForInAppForms()`. Preview tokens only read a saved draft and expire after 30 minutes. The native SDKs keep them in memory only and never log them.

### Monitoring Form Lifecycle Events

> Form lifecycle events are available in SDK version 2.4.0 and higher.

- [Android](https://github.com/klaviyo/klaviyo-android-sdk#monitoring-form-lifecycle-events)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk#monitoring-form-lifecycle-events)

The SDK can notify your app when key form interactions occur, which is useful for forwarding engagement data to third-party analytics platforms like Amplitude, Segment, or Mixpanel.

To subscribe, call `Klaviyo.registerFormLifecycleHandler` with a callback. The function returns an unsubscribe handle — call it when you no longer need events (e.g. on component unmount or user logout).

```typescript
import { Klaviyo, FormLifecycleEventType } from 'klaviyo-react-native-sdk';

const unsubscribe = Klaviyo.registerFormLifecycleHandler((event) => {
  switch (event.type) {
    case FormLifecycleEventType.Shown:
      console.log(`Form shown — id: ${event.formId}, name: ${event.formName}`);
      break;

    case FormLifecycleEventType.Dismissed:
      console.log(
        `Form dismissed — id: ${event.formId}, name: ${event.formName}`
      );
      break;

    case FormLifecycleEventType.CtaClicked:
      console.log(
        `CTA clicked — id: ${event.formId}, name: ${event.formName}, ` +
          `button: ${event.buttonLabel}, url: ${event.deepLinkUrl}`
      );
      break;
  }
});

// Later, when you no longer need events:
unsubscribe();
```

The handler is invoked on the JavaScript thread. Only one handler can be active at a time — calling `registerFormLifecycleHandler` a second time automatically removes the previous subscription before registering the new one.

## Geofencing

> Geofencing support is available in SDK version 2.2.0 and higher.

[Geofencing](https://help.klaviyo.com/hc/en-us/articles/45194892526747) allows you to trigger events when users enter or exit geographic regions. The Klaviyo SDK monitors geofences configured in your Klaviyo account and automatically tracks geofence enter and exit events. The SDK automatically handles geofence synchronization with your Klaviyo account—when you add, update, or remove geofences in Klaviyo, the SDK will automatically sync these changes on the next app launch or when the API key changes.

### Prerequisites

Integrating geofencing is highly platform-specific as it utilizes the native monitoring systems. Begin by thoroughly reviewing the setup
instructions for Geofencing in the README from each native Klaviyo SDK:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk?tab=readme-ov-file#geofencing)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#geofencing)

### Module Configuration

The Location module is included by default. To exclude it (e.g. if you are not using geofencing and want to reduce binary size or avoid location permission requirements):

> **Note:** In the next major version, the Location module likely will be **excluded by default**.
> If your app uses geofencing, we recommend explicitly opting in now to avoid disruption during the upgrade.

**iOS** — In your `Podfile`, before the `target` block:

```ruby
ENV['KLAVIYO_INCLUDE_LOCATION'] = 'false'
```

Then run `pod install`.

**Android** — In your app's `gradle.properties`:

```properties
klaviyoIncludeLocation=false
```

If the module is excluded, calls to geofencing methods will log an error and no-op.

### Setup

To enable geofencing in your app, you must:

1. Configure location permissions in your app's platform-specific configuration files
2. Call `Klaviyo.registerGeofencing()` after initializing the SDK

3. Register for geofencing after initializing the SDK:

   ```typescript
   import { Klaviyo } from 'klaviyo-react-native-sdk';

   // After initializing with your public API key
   Klaviyo.registerGeofencing();
   ```

### Unregistering from Geofencing

If at any point you need to stop monitoring geofences, e.g. when the user logs out or opts out of location tracking, you may call:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

Klaviyo.unregisterGeofencing();
```

After unregistering, the SDK will stop monitoring geofences and will no longer report geofence transition events. You can call `registerGeofencing()` again to resume monitoring.

## Mobile Inbox

> Mobile Inbox is available in SDK version 2.9.0 and higher. It requires the native
> [iOS 5.8.0](https://github.com/klaviyo/klaviyo-swift-sdk/releases/tag/5.8.0) and
> [Android 4.8.0](https://github.com/klaviyo/klaviyo-android-sdk/releases/tag/4.8.0) SDKs, or newer.

Mobile Inbox keeps the Klaviyo push notifications delivered to a device in an on-device inbox, so your app can show them in its own UI after the notification has left the notification center. The native SDKs capture and store each push (up to 100 messages per company, newest kept) and track read and archived state. The React Native SDK exposes that store to JavaScript. It does not provide inbox UI, and it does not open a message's destination for you.

### Prerequisites

Capture happens natively, because JavaScript cannot run while a push is being delivered. Begin by reviewing the Mobile Inbox
setup in the README from each native Klaviyo SDK:

- [Android](https://github.com/klaviyo/klaviyo-android-sdk?tab=readme-ov-file#mobile-inbox)
- [iOS](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#mobile-inbox)

### Module Configuration

Unlike In-App Forms and Geofencing, the Mobile Inbox module is **not** included by default. Opt in on each platform you ship:

**iOS** — In your `Podfile`, before the `target` block:

```ruby
ENV['KLAVIYO_INCLUDE_INBOX'] = 'true'
```

Then run `pod install`.

**Android** — In your app's `gradle.properties`:

```properties
klaviyoIncludeInbox=true
```

If the module is not included, inbox calls log an error and reject with an `InboxError` whose code is `INBOX_UNAVAILABLE`. `Klaviyo.subscribe` is the exception: it logs the error and returns a no-op unsubscribe function.

### Setup

After opting in, the only remaining step is on iOS, where capture runs in your Notification Service Extension. Android needs nothing further: the module captures Klaviyo pushes at app launch, without a register call.

**iOS** — Set up the Notification Service Extension and App Group as described in the [native iOS README](https://github.com/klaviyo/klaviyo-swift-sdk?tab=readme-ov-file#mobile-inbox), then add the `KlaviyoInboxExtension` pod to your extension target and capture each push before your other work. If you opted in to Swift Package Manager, skip the pod: the extension links the `KlaviyoInboxExtension` package instead, as described in [Opt in to Swift Package Manager](#opt-in-to-swift-package-manager-early-access).

```swift
import KlaviyoInboxExtension

// In your extension's didReceive, capture the push before calling the content handler.
// didReceive is not async, so run the capture in a Task and call the content handler after it finishes.
Task {
    await KlaviyoInboxExtensionSDK.capture(userInfo: request.content.userInfo)
    // Then continue with your usual handling, which ends by calling contentHandler
    KlaviyoExtensionSDK.handleNotificationServiceDidReceivedRequest(
        request: request,
        bestAttemptContent: bestAttemptContent,
        contentHandler: contentHandler)
}
```

For a runnable reference, see the example app's [NotificationService.swift](example/ios/KlaviyoReactNativeSdkExampleExtension/NotificationService.swift).

> **Note:** Capture is best-effort. A push is not captured when notifications are not allowed for your app, when the iOS App Group is missing or misconfigured, or when the store write takes longer than one second. The notification is still delivered.

### Fetching Messages

`Klaviyo.fetchPage()` returns one page of messages, newest first. By default a page holds unarchived messages, read or unread. Set the page size (1-100, default 20) or filter by read and archived state, and pass `nextCursor` from one page into the next call to keep paging. `Klaviyo.fetchUnreadCount()` returns the count of unread, unarchived messages, which is what an inbox badge might show.

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

// First page of active messages, then the next one
const page = await Klaviyo.fetchPage({ pageSize: 20 });
if (page.nextCursor) {
  const nextPage = await Klaviyo.fetchPage({ cursor: page.nextCursor });
}

const unread = await Klaviyo.fetchUnreadCount();
```

Reads cover the company the SDK was initialized with, so they return empty results until `Klaviyo.initialize` has run. A failure rejects with an `InboxError` carrying a stable `InboxErrorCode`.

`fetchPage`, `fetchUnreadCount`, `clearAll` and `InboxFilter.where` also take `types`, a list of `'push'` and `'unknown'`. Leave it out to match every type, including `'unknown'` (a message type this SDK version does not know). An empty list matches nothing, and a cursor only works with the types it was issued for.

```typescript
const pushes = await Klaviyo.fetchPage({ types: ['push'] });
const unreadPushes = await Klaviyo.fetchUnreadCount({ types: ['push'] });
await Klaviyo.clearAll({ types: ['unknown'] });
```

A message has an envelope and typed `content`. Check `content.type` to reach a push's `actions` and `customData`:

```typescript
if (message.content.type === 'push') {
  const { actions, customData } = message.content;
}
```

A push's `badge` is what the push set for the app icon, not the inbox's unread count: use `Klaviyo.fetchUnreadCount()` for that.

### Updating Message State

Read and archived state are independent, and are stored on the device only. A message's current state is `message.state`; the change you ask for is an `InboxMessageStateChange`: `'read'`, `'unread'`, `'archived'` or `'unarchived'`. Use `updateMessageState` for one message, `updateMessageStatesByIds` for a list, or `updateMessageStates` with an `InboxFilter` to change many at once. Bulk calls return how many messages actually changed, and repeating a call returns 0.

```typescript
import {
  Klaviyo,
  InboxFilter,
  InboxReadFilter,
  InboxArchiveFilter,
} from 'klaviyo-react-native-sdk';

// One message
await Klaviyo.updateMessageState(message.id, 'read');

// Archive every active message
await Klaviyo.updateMessageStates(
  'archived',
  InboxFilter.where(InboxReadFilter.All, InboxArchiveFilter.Active)
);

// Mark every unread message as read
await Klaviyo.updateMessageStates(
  'read',
  InboxFilter.where(InboxReadFilter.Unread, InboxArchiveFilter.Active)
);
```

`Klaviyo.resetProfile()` clears the inbox (see [Reset Profile](#reset-profile)). `Klaviyo.clearAll()` removes the current company's messages without resetting the profile.

### Observing Changes

`Klaviyo.subscribe` calls your handler when a push is captured, a message's state changes, or messages are cleared. The event carries no data: fetch the page you are showing again. It returns a function that removes the handler. Changes that happen while the app is suspended are not replayed, so also fetch on launch and when the app returns to the foreground.

```typescript
const unsubscribe = Klaviyo.subscribe(() => {
  // Fetch again here
});

// Later, e.g. when the screen unmounts
unsubscribe();
```

### Tracking Clicks

When the user taps a message, or one of the buttons your UI shows for it (built from the `actions` of a push's content, `message.content.actions`), call `Klaviyo.trackMessageClick`. It records a **Clicked Inbox Message** event, and does not mark the message read or open its destination. Navigating to `message.defaultDestination` or `action.destination` stays with your app. The SDK does not mark messages read automatically, so also update message state where it fits your UI.

```typescript
// The user tapped the message
await Klaviyo.trackMessageClick(message.id);

// The user tapped one of its buttons
await Klaviyo.trackMessageClick(message.id, { actionId: action.id });
```

## SDK Logging

The SDK logs diagnostic information to the system console (Logcat on Android, unified logging on iOS) and, from its
JavaScript layer, to the JavaScript console.
Logging is enabled by default. To silence all Klaviyo SDK log output at runtime, or turn it back on:

```typescript
import { Klaviyo } from 'klaviyo-react-native-sdk';

// Disable all SDK logging
Klaviyo.setLoggingEnabled(false);

// Re-enable SDK logging
Klaviyo.setLoggingEnabled(true);

// Read the current logging state
Klaviyo.isLoggingEnabled((enabled: boolean) => {
  console.log(`Klaviyo SDK logging enabled: ${enabled}`);
});
```

Notes:

- **JavaScript logging**: `setLoggingEnabled` silences the SDK's JavaScript console messages as well as the native logs.
  When the SDK loads, it adopts the setting native already holds, so a level set in the Android manifest, or a setting
  that survives a JavaScript reload, carries over. A later change made only in native code is not seen by the
  JavaScript layer; use `Klaviyo.setLoggingEnabled` to change it. Errors the SDK throws, such as when the native module
  is not linked, are exceptions rather than log output and are not silenced.

Platform notes:

- **iOS**: The toggle does not affect logging from `KlaviyoSwiftExtension`, which runs in a separate
  app extension process for rich push notifications.
- **Android**: Log verbosity can also be configured statically via the `com.klaviyo.core.log_level`
  manifest metadata tag; see the
  [Android SDK documentation](https://github.com/klaviyo/klaviyo-android-sdk#troubleshooting) for details.
  Re-enabling logging at runtime restores the previously configured log level.

## Troubleshooting

Use the [troubleshooting guide](Troubleshooting.md) to resolve common issues with the Klaviyo React Native SDK.
If the issues you are facing isn't in the troubleshooting guide, and you believe it's a bug in the SDK,
please file an [issue](https://github.com/klaviyo/klaviyo-react-native-sdk/issues) in our repository.

## Contributing

Refer to the [contributing guide](.github/CONTRIBUTING.md) to learn how to contribute to the Klaviyo React Native SDK.
We welcome your feedback in the
[issues](https://github.com/klaviyo/klaviyo-react-native-sdk/issues) section of our public GitHub repository.

## License

The Klaviyo React Native SDK is available under the terms of the MIT license. See [LICENSE](./LICENSE) for more info.

## Code Documentation

Browse complete autogenerated code documentation [here](https://klaviyo.github.io/klaviyo-react-native-sdk/).
