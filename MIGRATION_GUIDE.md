# React Native SDK Migration Guide

This guide outlines how developers can migrate from older versions of our SDK to newer ones.

## Migrating to the next release: native iOS SDK through Swift Package Manager

CocoaPods trunk is read-only since December 2, 2026. Regular CocoaPods support for the native iOS SDK ended at
5.6.0, and no later release is published there. This SDK now links the native iOS SDK through Swift Package
Manager (`spm_dependency` in the podspec).

**What to do**

- Make sure you are on React Native 0.76 or later (the version we already support). On a version without
  `spm_dependency` (below 0.75), `pod install` stops with an error.
- Remove any `pod 'KlaviyoSwift'`, `pod 'KlaviyoForms'`, `pod 'KlaviyoLocation'` or `pod 'KlaviyoCore'` lines
  from your Podfile. Leaving them in adds a second copy and fails the build with "Redefinition of module".
- If you have a notification service extension, remove `pod 'KlaviyoSwiftExtension'` from its Podfile target.
  This SDK links the native SDK into your app target but not into the extension, so link it into the
  extension yourself, either with the Podfile helper this SDK ships or by adding the package in Xcode. The
  steps for both are in the README under
  [Notification service extension](README.md#notification-service-extension-rich-push-and-badge-count).
  Expo apps get this from the Klaviyo Expo plugin. If you leave `pod 'KlaviyoSwiftExtension'` in place,
  `pod install` still succeeds with a warning, and the extension stays on the old CocoaPods 5.6.0 copy.

- Run `pod install`.
- If the Swift Package Manager link does not work for your project, you can keep installing the native SDK with
  CocoaPods until the May 2027 release. See
  [Legacy: install the native SDK with CocoaPods](README.md#legacy-install-the-native-sdk-with-cocoapods-until-the-may-2027-release).

`import KlaviyoSwift` in your app target keeps working.

## Migrating to v2.5.0

### Android's `automatic_push_token_forwarding` flag is now three-valued

On Android, `automatic_push_token_forwarding` has three states, because leaving it unset is
different from setting it to `false`:

| Value                 | Behavior                                                                                                                                                                                                                                                                                                              |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **not set** (default) | The native SDK forwards a token whenever FCM delivers one to its bundled `KlaviyoPushService`. This is the SDK's original behavior and requires no manifest changes. On React Native, `Klaviyo.initialize()` runs from JS after `Application.onCreate`, so a token FCM delivers before that call is silently dropped. |
| **`true`**            | Additionally fetches and registers the current token at `Klaviyo.initialize()` and on each foreground.                                                                                                                                                                                                                |
| **`false`**           | No automatic forwarding at all — call `Klaviyo.setPushToken(...)` yourself.                                                                                                                                                                                                                                           |

**No action is required** to keep current behavior — the unset default matches what this SDK has
always done. If you prefer to own the push-token pipeline entirely, set the flag to `false` and
continue calling `Klaviyo.setPushToken(...)` yourself:

```xml
<meta-data
    android:name="com.klaviyo.push.automatic_push_token_forwarding"
    android:value="false" />
```

See the [README](./README.md#collecting-push-tokens) for full token-collection guidance.

> **Looking ahead:** a future **major** release may default `automatic_push_token_forwarding` to
> `true` (in addition to enabling `automatic_push_open_tracking` by default), bringing automatic
> push integration to parity across platforms. This is a non-breaking, forward-looking heads-up —
> nothing changes until that release.

## Migrating to v2.0.0

### In-App Forms

As a result of changes summarized below, you may wish to revisit the logic of when you call `registerForInAppForms()` when upgrading from 1.2.0, particularly if you were registering than once per application session. Consult the [README](./README.md#in-app-forms) for the latest integration instructions.

#### Updated behaviors

- In version 1.2.0, calling `registerForInAppForms()` functioned like a "fetch" that would check if a form was available and if yes, display it. Version 2.0.0 changes this behavior so that `registerForInAppForms()` sets up a persistent listener that will be ready to display a form if and when one is targeted to the current profile.
- A deep link from an In-App Form will now be issued _after_ the form has closed, instead of during the close animation in order to prevent a race condition if the host application expects the form to be closed before handling the deep link.

#### Configurable In-App Form session timeout

Introduced a configurable session timeout for In-App Forms, which defaults to 60 minutes, as an optional argument to `registerForInAppForms()`.

#### New `unregisterFromInAppForms()` method

Because the `registerForInAppForms()` method now functions as a persistent listener rather than a "fetch", we've introduced an [`unregisterFromInAppForms()` method](./README.md#unregister-from-in-app-forms) so you can stop listening for In-App Forms at appropriate times, such as when a user logs out.
