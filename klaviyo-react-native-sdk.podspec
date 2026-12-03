require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name         = package["name"]
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => "13.0" }
  s.source       = { :git => "https://github.com/klaviyo/klaviyo-react-native-sdk.git", :tag => "#{s.version}" }
  s.source_files = "ios/**/*.{h,m,mm,swift}"
  s.resources    = ["ios/klaviyo-sdk-configuration.plist"]

  s.pod_target_xcconfig = { "DEFINES_MODULE" => "YES" }

  s.dependency "React-Core"
  # The native Klaviyo SDK is consumed through Swift Package Manager, not CocoaPods.
  # There is deliberately no s.dependency fallback: new native versions are not
  # published to CocoaPods trunk, so a pod fallback would silently ship an old SDK.
  # spm_dependency is provided by React Native from 0.75; the README supports 0.76+.
  unless respond_to?(:spm_dependency, true)
    raise "klaviyo-react-native-sdk links the native Klaviyo SDK through spm_dependency, which this React Native version does not provide (it arrives in 0.75). This SDK supports React Native 0.76 and later."
  end

  # These two lines are edited by ./configure-sdk.sh. Released builds must keep an exactVersion pin
  # (checked by .github/scripts/check-native-pins.sh).
  klaviyo_swift_version = "5.6.0"
  klaviyo_swift_requirement = { kind: "exactVersion", version: klaviyo_swift_version }

  # Optional location and forms; included by default, set to 'false' to exclude
  products = ["KlaviyoSwift"]
  products << "KlaviyoLocation" if ENV['KLAVIYO_INCLUDE_LOCATION'] != 'false'
  products << "KlaviyoForms" if ENV['KLAVIYO_INCLUDE_FORMS'] != 'false'

  spm_dependency(s,
    url: "https://github.com/klaviyo/klaviyo-swift-sdk.git",
    requirement: klaviyo_swift_requirement,
    products: products
  )

  s.default_subspecs = :none

end
