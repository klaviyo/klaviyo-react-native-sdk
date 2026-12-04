# Links the KlaviyoSwiftExtension Swift package product into a notification service extension target.
#
# The SDK podspec links the native SDK into the app through spm_dependency. A notification service
# extension has no Klaviyo pod to attach that to, so call this from the Podfile's post_install:
#
#   require_relative '../node_modules/klaviyo-react-native-sdk/ios/klaviyo_extension_spm'
#   post_install do |installer|
#     klaviyo_link_extension_spm(installer, 'MyNotificationServiceExtension')
#   end
#
# The two klaviyo_swift_* lines are edited by ./configure-sdk.sh and checked by
# .github/scripts/check-native-pins.sh; keep the same release as klaviyo-react-native-sdk.podspec.
def klaviyo_link_extension_spm(installer, extension_target_name, product: "KlaviyoSwiftExtension")
  klaviyo_swift_version = "5.6.0"
  klaviyo_swift_requirement = { kind: "exactVersion", version: klaviyo_swift_version }
  url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  target = nil
  project = installer.aggregate_targets.map(&:user_project).uniq.find do |p|
    target = p.targets.find { |t| t.name == extension_target_name }
  end
  raise "klaviyo_link_extension_spm: no target named #{extension_target_name} in the app's Xcode project" unless target

  pkg_class = Xcodeproj::Project::Object::XCRemoteSwiftPackageReference
  pkg = project.root_object.package_references.find { |p| p.class == pkg_class && p.repositoryURL == url }
  unless pkg
    pkg = project.new(pkg_class)
    pkg.repositoryURL = url
    project.root_object.package_references << pkg
  end
  pkg.requirement = klaviyo_swift_requirement

  dep_class = Xcodeproj::Project::Object::XCSwiftPackageProductDependency
  dep = target.package_product_dependencies.find { |d| d.class == dep_class && d.package == pkg && d.product_name == product }
  unless dep
    dep = project.new(dep_class)
    dep.package = pkg
    dep.product_name = product
    target.package_product_dependencies << dep
  end

  phase = target.frameworks_build_phase
  unless phase.files.any? { |f| f.product_ref == dep }
    build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
    build_file.product_ref = dep
    phase.files << build_file
  end

  project.save
  Pod::UI.puts "[Klaviyo] Linked #{product} (#{klaviyo_swift_version}) into #{extension_target_name}"
end
