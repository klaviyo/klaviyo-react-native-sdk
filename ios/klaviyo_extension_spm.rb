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
# Call it unconditionally. It follows the same switch as the podspec: with KLAVIYO_NATIVE_VIA_SPM set to 'true' it
# links the package, and otherwise it removes the link it added earlier. The link lives in your .xcodeproj, so it
# stays there after you turn the opt-in off, and with the extension's CocoaPods pod back the extension would link
# the native SDK twice. Running this on every `pod install` takes it out.
#
# The two klaviyo_swift_* lines are edited by ./configure-sdk.sh and checked by
# .github/scripts/check-native-pins.sh; keep the same release as klaviyo-react-native-sdk.podspec.
def klaviyo_link_extension_spm(installer, extension_target_name, product: "KlaviyoSwiftExtension")
  klaviyo_swift_version = "5.7.0"
  klaviyo_swift_requirement = { kind: "exactVersion", version: klaviyo_swift_version }
  url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  target = nil
  project = installer.aggregate_targets.map(&:user_project).uniq.find do |p|
    target = p.targets.find { |t| t.name == extension_target_name }
  end
  raise "klaviyo_link_extension_spm: no target named #{extension_target_name} in the app's Xcode project" unless target

  unless ENV['KLAVIYO_NATIVE_VIA_SPM'] == 'true'
    klaviyo_unlink_extension_spm(project, target, extension_target_name, product)
    return
  end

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

# Removes this product's package link from the extension target, and the package reference behind it when no
# target still uses it. Only the link made for this product is touched, never other packages in the project.
def klaviyo_unlink_extension_spm(project, target, extension_target_name, product)
  dep_class = Xcodeproj::Project::Object::XCSwiftPackageProductDependency
  earlier = target.package_product_dependencies.select { |d| d.class == dep_class && d.product_name == product }
  return if earlier.empty?

  earlier_packages = earlier.map(&:package).compact
  phase = target.frameworks_build_phase
  earlier.each do |dep|
    phase.files.select { |f| f.product_ref == dep }.each(&:remove_from_project)
    target.package_product_dependencies.delete(dep)
    dep.remove_from_project
  end
  still_used = project.targets.flat_map { |t| t.package_product_dependencies.map(&:package) }
  earlier_packages.uniq.reject { |pkg| still_used.include?(pkg) }.each(&:remove_from_project)

  project.save
  Pod::UI.puts "[Klaviyo] Removed the #{product} package link from #{extension_target_name}, because " \
               "KLAVIYO_NATIVE_VIA_SPM is not 'true'. The extension uses its CocoaPods pod."
end
