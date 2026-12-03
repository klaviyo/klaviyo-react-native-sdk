# Links the KlaviyoSwiftExtension SwiftPM product into the notification service extension target.
# KlaviyoSwiftExtension 5.7.0+ is not published to CocoaPods trunk, so the extension target depends on
# this local pod instead of `pod 'KlaviyoSwiftExtension'`. The two lines below are edited by
# ./configure-sdk.sh and checked by .github/scripts/check-native-pins.sh.
Pod::Spec.new do |s|
  s.name         = "KlaviyoExtensionSPM"
  s.version      = "0.0.1"
  s.summary      = "Links KlaviyoSwiftExtension (Swift Package Manager) into the example's extension target"
  s.homepage     = "https://github.com/klaviyo/klaviyo-swift-sdk"
  s.license      = { :type => "MIT" }
  s.author       = "Klaviyo"
  s.platforms    = { :ios => "13.0" }
  s.source       = { :path => "." }
  s.source_files = "Sources/**/*.swift"
  s.swift_version = "5.7"

  klaviyo_swift_version = "5.6.0"
  klaviyo_swift_requirement = { kind: "exactVersion", version: klaviyo_swift_version }

  spm_dependency(s,
    url: "https://github.com/klaviyo/klaviyo-swift-sdk.git",
    requirement: klaviyo_swift_requirement,
    products: ["KlaviyoSwiftExtension"]
  )
end
