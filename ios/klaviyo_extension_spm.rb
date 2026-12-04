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
# The three klaviyo_swift_* lines are edited by ./configure-sdk.sh and checked by
# .github/scripts/check-native-pins.sh; keep them in step with klaviyo-react-native-sdk.podspec.
# The helper is idempotent: it replaces any earlier Klaviyo package link on the extension target,
# so switching between GitHub and a local checkout (internal dev only) is safe.
def klaviyo_link_extension_spm(installer, extension_target_name, product: "KlaviyoSwiftExtension")
  klaviyo_swift_version = "5.7.0"
  klaviyo_swift_requirement = { kind: "exactVersion", version: klaviyo_swift_version }
  # A GitHub URL, or an absolute path to a local klaviyo-swift-sdk checkout (internal dev only).
  klaviyo_swift_url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  target = nil
  project = installer.aggregate_targets.map(&:user_project).uniq.find do |p|
    target = p.targets.find { |t| t.name == extension_target_name }
  end
  raise "klaviyo_link_extension_spm: no target named #{extension_target_name} in the app's Xcode project" unless target

  remote_class = Xcodeproj::Project::Object::XCRemoteSwiftPackageReference
  local_class = Xcodeproj::Project::Object::XCLocalSwiftPackageReference
  dep_class = Xcodeproj::Project::Object::XCSwiftPackageProductDependency
  phase = target.frameworks_build_phase

  # Remove an earlier link of this product, and the package reference it used if no target still uses it.
  # Only the reference behind this product's own earlier link is touched, never a customer's other packages.
  earlier = target.package_product_dependencies.select { |d| d.class == dep_class && d.product_name == product }
  earlier_packages = earlier.map(&:package).compact
  earlier.each do |dep|
    phase.files.select { |f| f.product_ref == dep }.each(&:remove_from_project)
    target.package_product_dependencies.delete(dep)
    dep.remove_from_project
  end
  still_used = project.targets.flat_map { |t| t.package_product_dependencies.map(&:package) }
  earlier_packages.uniq.reject { |pkg| still_used.include?(pkg) }.each(&:remove_from_project)

  if File.exist?(klaviyo_swift_url)
    pkg = project.new(local_class)
    pkg.relative_path = klaviyo_swift_url
  else
    pkg = project.new(remote_class)
    pkg.repositoryURL = klaviyo_swift_url
    pkg.requirement = klaviyo_swift_requirement
  end
  project.root_object.package_references << pkg

  dep = project.new(dep_class)
  dep.package = pkg
  dep.product_name = product
  target.package_product_dependencies << dep

  build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
  build_file.product_ref = dep
  phase.files << build_file

  project.save
  source = File.exist?(klaviyo_swift_url) ? "local checkout #{klaviyo_swift_url}" : klaviyo_swift_version
  Pod::UI.puts "[Klaviyo] Linked #{product} (#{source}) into #{extension_target_name}"
end
