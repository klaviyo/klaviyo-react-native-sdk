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
  unless ENV['KLAVIYO_NATIVE_VIA_COCOAPODS'] == 'true' || respond_to?(:spm_dependency, true)
    raise "klaviyo-react-native-sdk links the native Klaviyo SDK through spm_dependency, which this React Native version does not provide (it arrives in 0.75). This SDK supports React Native 0.76 and later."
  end

  # These two lines are edited by ./configure-sdk.sh. Released builds must keep an exactVersion pin
  # (checked by .github/scripts/check-native-pins.sh).
  klaviyo_swift_version = "rel/5.7.0"
  klaviyo_swift_requirement = { kind: "branch", branch: klaviyo_swift_version }
  # A GitHub URL, or an absolute path to a local klaviyo-swift-sdk checkout (internal dev only, set by ./configure-sdk.sh).
  klaviyo_swift_url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  # Optional location and forms; included by default, set to 'false' to exclude
  products = ["KlaviyoSwift"]
  products << "KlaviyoLocation" if ENV['KLAVIYO_INCLUDE_LOCATION'] != 'false'
  products << "KlaviyoForms" if ENV['KLAVIYO_INCLUDE_FORMS'] != 'false'

  if ENV['KLAVIYO_NATIVE_VIA_COCOAPODS'] == 'true'
    # LEGACY, removed with the May 2027 release. Opt-in fallback that installs the native SDK as
    # CocoaPods, served from the Specs/ tree in klaviyo-swift-sdk (trunk is read-only). The app's
    # Podfile must list both sources, before the pods:
    #   source 'https://github.com/klaviyo/klaviyo-swift-sdk.git'
    #   source 'https://cdn.cocoapods.org/'
    # Only a released version can be resolved this way; a branch or commit pin is an SPM-only option.
    unless klaviyo_swift_requirement[:kind] == "exactVersion" && klaviyo_swift_url.start_with?("https://")
      raise "KLAVIYO_NATIVE_VIA_COCOAPODS needs a released klaviyo_swift_version from GitHub, not '#{klaviyo_swift_version}' at '#{klaviyo_swift_url}'."
    end
    s.dependency "KlaviyoSwift", klaviyo_swift_version
    s.dependency "KlaviyoLocation", klaviyo_swift_version if ENV['KLAVIYO_INCLUDE_LOCATION'] != 'false'
    s.dependency "KlaviyoForms", klaviyo_swift_version if ENV['KLAVIYO_INCLUDE_FORMS'] != 'false'
  else
    spm_dependency(s,
      url: klaviyo_swift_url,
      requirement: klaviyo_swift_requirement,
      products: products
    )

    # A leftover `pod 'KlaviyoSwiftExtension'` installs without error, but it is the old trunk 5.6.0 copy and
    # not the version this SDK links, so warn once. The extension needs the Podfile helper or the Xcode package
    # instead (see the README). Skipped when there is no Podfile to read, such as `pod ipc spec`.
    podfile = Pod::Config.instance.podfile rescue nil
    if podfile && !$klaviyo_extension_pod_warned &&
       podfile.dependencies.any? { |d| d.name == "KlaviyoSwiftExtension" || d.name.start_with?("KlaviyoSwiftExtension/") }
      $klaviyo_extension_pod_warned = true
      Pod::UI.warn "Your Podfile still lists pod 'KlaviyoSwiftExtension'. The native Klaviyo SDK now comes from " \
                   "Swift Package Manager, and the pod is not published for new versions, so the extension keeps the " \
                   "old CocoaPods 5.6.0 copy while the app uses #{klaviyo_swift_version}. Remove the pod and link the " \
                   "extension with klaviyo_link_extension_spm or the Xcode package: " \
                   "https://github.com/klaviyo/klaviyo-react-native-sdk#notification-service-extension-rich-push-and-badge-count"
    end
  end

  s.default_subspecs = :none

end
