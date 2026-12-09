# Troubleshooting Guide

## Android Troubleshooting

### `minSdkVersion` Issues

We have seen projects, particularly on react-native versions `0.72.x` and `0.71.x`, that required a `minSdkVersion`
of `24`, despite the Klaviyo Android SDK supporting API 23+. If you encounter this, please file an issue in our
repository and provide version numbers of your react-native dependencies.

## iOS Troubleshooting

### CocoaPods Installation Issues

1. If you are seeing issues related to `minimum deployment target` when installing pods, you may need to update your
   minimum iOS version to 13.0 in your Podfile with one of the following strategies:
   - Specify iOS version directly in the `Podfile`:
     ```ruby
     MIN_IOS_OVERRIDE = '13.0'
     if Gem::Version.new(MIN_IOS_OVERRIDE) > Gem::Version.new(min_ios_version_supported)
         min_ios_version_supported = MIN_IOS_OVERRIDE
     end
     # existing code
     platform :ios, min_ios_version_supported
     ```
   - Set the deployment target to 13.0 in XCode, and then pull `IPHONEOS_DEPLOYMENT_TARGET` from the XCode project:

     ```ruby
     #######
     # Read min iOS version from Xcode project and set as min iOS version for Podfile
     require 'xcodeproj'

     project_path = './YOUR_XCODE_PROJECT.xcodeproj'
     project = Xcodeproj::Project.open(project_path)
     min_ios_version_supported = project.build_configurations.first.build_settings['IPHONEOS_DEPLOYMENT_TARGET']
     ######

     platform :ios, min_ios_version_supported
     ```

2. If `pod install` fails with `None of your spec sources contain a spec satisfying the dependency: KlaviyoSwift`,
   the Podfile is missing Klaviyo's CocoaPods source. Native iOS SDK releases after 5.6.0 are not on CocoaPods trunk.
   Add `source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'` and `source 'https://cdn.cocoapods.org/'` at the
   top of `ios/Podfile` (see [iOS installation](README.md#ios-1)). `pod repo update` does not fix it. If the lines are
   there and `pod install` still reports version mismatch errors for `KlaviyoSwift`, run `pod update KlaviyoSwift`
   as indicated in the error message to update your local pods spec repo.

### Swift Package Manager opt-in issues

These apply only if you set `KLAVIYO_NATIVE_VIA_SPM` (see
[Opt in to Swift Package Manager](README.md#opt-in-to-swift-package-manager-early-access)).

- `KLAVIYO_NATIVE_VIA_SPM links the native Klaviyo SDK through spm_dependency, which this React Native version does not provide`:
  upgrade React Native to 0.76 or later, or remove the line to use CocoaPods.
- `Redefinition of module 'KlaviyoSwift'`: a `pod 'KlaviyoSwift'` (or Forms, Location or Core) line in your Podfile
  adds a second copy. Remove it.
- `No such module 'KlaviyoSwiftExtension'` in the notification service extension: the extension target does not have the
  package linked. Link it with the Podfile helper or in Xcode, as described in the README, and remove
  `pod 'KlaviyoSwiftExtension'` from the extension's Podfile target.
- Duplicate symbol errors in the extension: the package is linked and the extension also has
  `pod 'KlaviyoSwiftExtension'`. Remove the pod.
- Linker errors, or React Native's `pod install` warning "this might cause linker errors": the opt-in has been built
  with `use_frameworks! :linkage => :static` (as the example app does) and with `USE_FRAMEWORKS=dynamic`, each on the app
  and the extension. A project with no `use_frameworks!`, which is React Native's default template, has not been built.
  React Native prints the warning whenever the linkage is not dynamic, including for the static build that worked, so
  the warning alone is not a problem. If you do get a linker error, run `USE_FRAMEWORKS=dynamic pod install`.

### `UNUserNotificationCenter` delegate methods not being called

If you are not seeing the delegate methods for `UNUserNotificationCenter` being called in `AppDelegate`,
there are two possible reasons for this:

1. [Notifee](https://notifee.app/) intercepts the AppDelegate delegate methods and hence you may not receive
   the delegate calls if notifee is included in the iOS project. The solution is to remove notifee dependency
   from your project or exclude it for iOS.
2. Firebase iOS SDK also swizzles AppDelegate methods when configured on your iOS app. If after disabling notifee,
   if the delegates are still not called, this may be the reason. Method swizzling can be turned off by following
   [Firebase's documentation](https://firebase.google.com/docs/cloud-messaging/ios/client).

### Deep links in push notifications not getting sent over to React Native layer when the iOS app is terminated

When the iOS app is terminated (killed from the app switcher by swiping up), there is a bug in React Native that
prevents the native layer from calling the listeners set up in React Native to listen to incoming deep links.
The listener in question here is `Linking.getInitialURL()` which is expected to be called when a deep link is
available while the app is terminated.

You can find the open issue describing this problem on React Native's GitHub repository [Here](https://github.com/facebook/react-native/issues/32350).
There are many workarounds suggested in this issue's thread and a few other similar issues.
However, the workaround that worked for us involves intercepting the launch arguments in the app delegate and adding
a key `UIApplicationLaunchOptionsURLKey`, which React Native expects to be present when calling the `Linking.getInitialURL()` listener.

Here's a method to implement this workaround:

```swift
- (NSMutableDictionary *)getLaunchOptionsWithURL:(NSDictionary * _Nullable)launchOptions {
  NSMutableDictionary *launchOptionsWithURL = [NSMutableDictionary dictionaryWithDictionary:launchOptions];
  if (launchOptions[UIApplicationLaunchOptionsRemoteNotificationKey]) {
    NSDictionary *remoteNotification = launchOptions[UIApplicationLaunchOptionsRemoteNotificationKey];

    if (remoteNotification[@"url"]) {
      NSString *initialURL = remoteNotification[@"url"];
      if (!launchOptions[UIApplicationLaunchOptionsURLKey]) {
        launchOptionsWithURL[UIApplicationLaunchOptionsURLKey] = [NSURL URLWithString:initialURL];
      }
    }
  }
  return launchOptionsWithURL;
}
```

Ensure that this method is called from `application:didFinishLaunchingWithOptions:` before calling the superclass method with the
modified launch arguments, like so:

```swift
- (BOOL)application:(UIApplication *)application didFinishLaunchingWithOptions:(NSDictionary *)launchOptions
{
  self.moduleName = @"KlaviyoReactNativeSdkExample";
  self.initialProps = @{};

  // some more code ...

  NSMutableDictionary * launchOptionsWithURL = [self getLaunchOptionsWithURL:launchOptions];

  return [super application:application didFinishLaunchingWithOptions:launchOptionsWithURL];
}

```

This implementation is included in the example app in this repo and can be used for testing.
Make sure to use the URL scheme (rntest://) of the example app when testing.

### iOS APNS Token Troubleshooting

There is an open issue with [`@react-native-firebase/messaging`](https://github.com/invertase/react-native-firebase/issues/8022) where the SDK will uppercase any APNS token returned using `messaging().getAPNSToken()`.
You can verify this by adding a log the `AppDelegate.m` file that prints the deviceToken (you will need to convert to a hex string).
This might have no impact on your use case, but is something to consider when designing.

### iOS Geofencing Events not Firing

The delivery of geofence events to the Klaviyo SDK requires registering for geofences in the native iOS layer in `didFinishLaunchingWithOptions`. If you only call `Klaviyo.registerGeofencing()` in the React Native layer or any later in the lifecycle, triggered enter/exit events may not get delivered in a reliable manner as the native monitoring service relies on that AppDelegate entry point.
