# React Native SDK Migration Guide

This guide outlines how developers can migrate from older versions of our SDK to newer ones.

## Migrating to v2.8.0

### iOS: add Klaviyo's CocoaPods source to your Podfile

This version needs native Klaviyo iOS SDK 5.7.0. CocoaPods trunk is read-only and stopped at 5.6.0, so trunk cannot
supply it. Native releases after 5.6.0 are served from the `Specs/` folder of the
[klaviyo-swift-sdk](https://github.com/klaviyo/klaviyo-swift-sdk) repository, which CocoaPods can use as a source,
until the May 2027 release.

Add these two lines at the top of `ios/Podfile`, above any `target`:

```ruby
source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'
source 'https://cdn.cocoapods.org/'
```

- Without the lines, `pod install` fails with `None of your spec sources contain a spec satisfying the dependency:
KlaviyoSwift`. `pod repo update` does not fix it.
- Keep both lines. Declaring a `source` turns off CocoaPods' default trunk source, so the second line keeps it for
  your other pods.
- Expo apps: the Klaviyo Expo plugin writes these lines for you at prebuild from version 1.2.0.
- After the May 2027 release, new native releases are published only through Swift Package Manager, and this SDK
  will switch to it in its next major version.

If you have a notification service extension, pin its `KlaviyoSwiftExtension` pod to the native version this SDK uses.
Read the version from the `KlaviyoSwift` dependency in
`node_modules/klaviyo-react-native-sdk/klaviyo-react-native-sdk.podspec`:

```ruby
target 'YourNotificationServiceExtension' do
  pod 'KlaviyoSwiftExtension', 'X.Y.Z' # the version from the podspec
end
```

Left unversioned, the pod resolves to the newest version in the source, so it may drift ahead of this SDK's version in
later releases. The example app's Podfile (`example/ios/Podfile`) shows the extension pod pinned this way.

Then run `pod install` in the `ios` directory. If the project is already locked to an earlier native version, run
`pod update` with only the Klaviyo pods your Podfile uses instead, for example `pod update KlaviyoCore KlaviyoSwift`.

### Optional: try Swift Package Manager now

Swift Package Manager becomes the default in this SDK's next major version. To try it now, follow
[Opt in to Swift Package Manager](README.md#opt-in-to-swift-package-manager-early-access) in the README. It needs
React Native 0.76+, does not use the `source` lines, and changes how a notification service extension is linked.
Expo apps cannot opt in yet.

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
