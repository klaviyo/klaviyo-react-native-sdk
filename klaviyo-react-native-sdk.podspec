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

  # The native Klaviyo SDK. CocoaPods trunk stopped at 5.6.0, so releases after it are served from the Specs/ folder
  # of klaviyo-swift-sdk, a CocoaPods source that the app lists in its Podfile (see the README). By default this
  # podspec depends on exact versions of the Klaviyo pods.
  #
  # KLAVIYO_NATIVE_VIA_SPM=true links the native SDK through Swift Package Manager (spm_dependency) instead. That is
  # the only way to use a branch, a commit or a local checkout, and it becomes the default in the next major version.
  # spm_dependency is provided by React Native from 0.75; the README supports 0.76+.

  # These two lines are edited by ./configure-sdk.sh. Released builds must keep an exactVersion pin
  # (checked by .github/scripts/check-native-pins.sh).
  klaviyo_swift_version = "799b1b1eae8c841ac0ae21216affebcf664d250a"
  klaviyo_swift_requirement = { kind: "revision", revision: klaviyo_swift_version }
  # A GitHub URL, or an absolute path to a local klaviyo-swift-sdk checkout (internal dev only, set by ./configure-sdk.sh).
  klaviyo_swift_url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  # Optional location and forms; included by default, set to 'false' to exclude. Inbox is opt-in: 'true' to include.
  products = ["KlaviyoSwift"]
  products << "KlaviyoLocation" if ENV['KLAVIYO_INCLUDE_LOCATION'] != 'false'
  products << "KlaviyoForms" if ENV['KLAVIYO_INCLUDE_FORMS'] != 'false'
  products << "KlaviyoInbox" if ENV['KLAVIYO_INCLUDE_INBOX'] == 'true'

  if ENV['KLAVIYO_NATIVE_VIA_SPM'] == 'true'
    unless respond_to?(:spm_dependency, true)
      raise "KLAVIYO_NATIVE_VIA_SPM links the native Klaviyo SDK through spm_dependency, which this React Native version does not provide (it arrives in 0.75). This SDK supports React Native 0.76 and later."
    end

    spm_dependency(s,
      url: klaviyo_swift_url,
      requirement: klaviyo_swift_requirement,
      products: products
    )

    # A `pod 'KlaviyoSwiftExtension'` left in the Podfile gives the extension a CocoaPods copy of the native SDK, which may
    # not be the version the app links, and links the native SDK twice if the extension also gets the package from the
    # Podfile helper or Xcode. The same goes for `pod 'KlaviyoInboxExtension'` when Inbox is on, because the helper then
    # links that package product too. Warn once. Skipped when there is no Podfile to read, such as `pod ipc spec`.
    podfile = Pod::Config.instance.podfile rescue nil
    extension_pods = ["KlaviyoSwiftExtension"]
    extension_pods << "KlaviyoInboxExtension" if ENV['KLAVIYO_INCLUDE_INBOX'] == 'true'
    leftover = podfile ? extension_pods.select do |pod_name|
      podfile.dependencies.any? { |d| d.name == pod_name || d.name.start_with?("#{pod_name}/") }
    end : []
    if leftover.any? && !$klaviyo_extension_pod_warned
      $klaviyo_extension_pod_warned = true
      Pod::UI.warn "KLAVIYO_NATIVE_VIA_SPM is on, but your Podfile still lists #{leftover.map { |n| "pod '#{n}'" }.join(' and ')}. " \
                   "The extension would use the CocoaPods copy, not the Swift package the app links (#{klaviyo_swift_version}), and " \
                   "linking the package into it as well fails with duplicate symbols. Remove the pod(s) and link the " \
                   "extension with klaviyo_link_extension_spm or the Xcode package: " \
                   "https://github.com/klaviyo/klaviyo-react-native-sdk#opt-in-to-swift-package-manager-early-access"
    end
  else
    unless klaviyo_swift_requirement[:kind] == "exactVersion" && klaviyo_swift_url.start_with?("https://")
      raise "klaviyo-react-native-sdk needs a released native Klaviyo SDK version from GitHub, but klaviyo_swift_version is '#{klaviyo_swift_version}' at '#{klaviyo_swift_url}'. Run ./configure-sdk.sh --ios <version> to pin a release, or set KLAVIYO_NATIVE_VIA_SPM=true to use a branch, a commit or a local checkout through Swift Package Manager."
    end
    s.dependency "KlaviyoSwift", klaviyo_swift_version
    s.dependency "KlaviyoLocation", klaviyo_swift_version if ENV['KLAVIYO_INCLUDE_LOCATION'] != 'false'
    s.dependency "KlaviyoForms", klaviyo_swift_version if ENV['KLAVIYO_INCLUDE_FORMS'] != 'false'
    s.dependency "KlaviyoInbox", klaviyo_swift_version if ENV['KLAVIYO_INCLUDE_INBOX'] == 'true'
  end
  s.default_subspecs = :none

end
