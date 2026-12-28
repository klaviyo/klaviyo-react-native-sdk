# Links the KlaviyoSwiftExtension Swift package product into a notification service extension target, and with
# Mobile Inbox on (KLAVIYO_INCLUDE_INBOX = 'true') the KlaviyoInboxExtension product too, which is what captures a
# push for the inbox. Without it, Inbox captures nothing on this path and the extension still builds.
#
# The SDK podspec links the native SDK into the app through spm_dependency. A notification service
# extension has no Klaviyo pod to attach that to, so call this from the Podfile's post_install:
#
#   require_relative '../node_modules/klaviyo-react-native-sdk/ios/klaviyo_extension_spm'
#   post_install do |installer|
#     klaviyo_link_extension_spm(installer, 'MyNotificationServiceExtension')
#   end
#
# Call it unconditionally. It follows the same switches as the podspec: with KLAVIYO_NATIVE_VIA_SPM set to 'true' it
# links the package, and otherwise it removes the link it added earlier. The Inbox product follows
# KLAVIYO_INCLUDE_INBOX the same way, so turning Inbox off removes only that link. The links live in your
# .xcodeproj, so they stay there after you turn the opt-in off, and with the extension's CocoaPods pod back the
# extension would link the native SDK twice. Running this on every `pod install` takes them out.
#
# The three klaviyo_swift_* lines are edited by ./configure-sdk.sh and checked by
# .github/scripts/check-native-pins.sh; keep them in step with klaviyo-react-native-sdk.podspec.
#
# Running it again changes nothing in the Xcode project. It finds the objects it needs and creates
# only the ones that are missing:
#   - It reuses an existing package reference at the same location, even one another target
#     already uses, so a project never ends up with two references to the same package.
#   - It replaces the extension's link only when the location changes, for example between GitHub
#     and a local checkout (internal dev only).
#   - A change of version on the same GitHub URL updates the existing reference in place.
# An existing reference's requirement is changed only when it would not resolve to this SDK's
# version, and it is never lowered: a newer requirement is left alone with a warning, and every
# change is logged.
def klaviyo_link_extension_spm(installer, extension_target_name, product: "KlaviyoSwiftExtension")
  spm = ENV['KLAVIYO_NATIVE_VIA_SPM'] == 'true'
  inbox = ENV['KLAVIYO_INCLUDE_INBOX'] == 'true'
  not_spm = "KLAVIYO_NATIVE_VIA_SPM is not 'true'. The extension uses its CocoaPods pod."

  klaviyo_sync_extension_product(installer, extension_target_name, product, link: spm, unlink_reason: not_spm)
  klaviyo_sync_extension_product(
    installer, extension_target_name, "KlaviyoInboxExtension",
    link: spm && inbox,
    unlink_reason: spm ? "KLAVIYO_INCLUDE_INBOX is not 'true'. Mobile Inbox is off." : not_spm
  )
end

# Links one Swift package product into the extension target when `link` is true, and removes this product's link
# otherwise. Each product is handled on its own, so linking or removing one never touches the other.
def klaviyo_sync_extension_product(installer, extension_target_name, product, link:, unlink_reason:)
  klaviyo_swift_version = "799b1b1eae8c841ac0ae21216affebcf664d250a"
  klaviyo_swift_requirement = { kind: "revision", revision: klaviyo_swift_version }
  # A GitHub URL, or an absolute path to a local klaviyo-swift-sdk checkout (internal dev only).
  klaviyo_swift_url = "https://github.com/klaviyo/klaviyo-swift-sdk.git"

  target = nil
  project = installer.aggregate_targets.map(&:user_project).uniq.find do |p|
    target = p.targets.find { |t| t.name == extension_target_name }
  end
  raise "klaviyo_link_extension_spm: no target named #{extension_target_name} in the app's Xcode project" unless target

  unless link
    klaviyo_unlink_extension_spm(project, target, extension_target_name, product, unlink_reason)
    return
  end

  remote_class = Xcodeproj::Project::Object::XCRemoteSwiftPackageReference
  local_class = Xcodeproj::Project::Object::XCLocalSwiftPackageReference
  dep_class = Xcodeproj::Project::Object::XCSwiftPackageProductDependency
  phase = target.frameworks_build_phase
  local = File.exist?(klaviyo_swift_url)
  at_location = lambda do |pkg|
    if local
      pkg.class == local_class && pkg.relative_path == klaviyo_swift_url
    else
      pkg.class == remote_class && pkg.repositoryURL == klaviyo_swift_url
    end
  end

  # Keep this product's link if it already points at the right location. Remove any other link of this
  # product, and the package reference behind it unless a target still uses it. Only the reference behind
  # this product's own earlier link is touched, never a customer's other packages.
  earlier = target.package_product_dependencies.select { |d| d.class == dep_class && d.product_name == product }
  dep = earlier.find { |d| d.package && at_location.call(d.package) }
  stale = earlier - [dep]
  stale_packages = stale.map(&:package).compact
  stale.each do |old|
    phase.files.select { |f| f.product_ref == old }.each(&:remove_from_project)
    target.package_product_dependencies.delete(old)
    old.remove_from_project
  end
  still_used = project.targets.flat_map { |t| t.package_product_dependencies.map(&:package) }
  stale_packages.uniq.reject { |p| still_used.include?(p) }.each(&:remove_from_project)

  pkg = dep&.package || project.root_object.package_references.find { |p| at_location.call(p) }
  if pkg.nil?
    if local
      pkg = project.new(local_class)
      pkg.relative_path = klaviyo_swift_url
    else
      pkg = project.new(remote_class)
      pkg.repositoryURL = klaviyo_swift_url
      pkg.requirement = klaviyo_swift_requirement
    end
    project.root_object.package_references << pkg
  elsif !local
    klaviyo_update_requirement(pkg, klaviyo_swift_requirement)
  end

  if dep.nil?
    dep = project.new(dep_class)
    dep.package = pkg
    dep.product_name = product
    target.package_product_dependencies << dep
  end

  unless phase.files.any? { |f| f.product_ref == dep }
    build_file = project.new(Xcodeproj::Project::Object::PBXBuildFile)
    build_file.product_ref = dep
    phase.files << build_file
  end

  project.save
  source = local ? "local checkout #{klaviyo_swift_url}" : klaviyo_swift_version
  Pod::UI.puts "[Klaviyo] Linked #{product} (#{source}) into #{extension_target_name}"
end

# Removes this product's package link from the extension target, and the package reference behind it when no
# target still uses it. Only the link made for this product is touched, never other packages in the project.
def klaviyo_unlink_extension_spm(project, target, extension_target_name, product, reason = "KLAVIYO_NATIVE_VIA_SPM is not 'true'. The extension uses its CocoaPods pod.")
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
  Pod::UI.puts "[Klaviyo] Removed the #{product} package link from #{extension_target_name}, because #{reason}"
end

# Sets the requirement on a package reference that already exists, only when it needs to change.
#   - Already equal, or a range that includes this SDK's exact version: nothing to do.
#   - Newer than this SDK's exact version: left alone with a warning, so the helper never lowers it.
#   - Anything else (older, a branch, a revision): set to this SDK's requirement, and log the change.
def klaviyo_update_requirement(pkg, wanted)
  wanted = wanted.transform_keys(&:to_s)
  current = pkg.requirement || {}
  return if current == wanted

  ours = wanted["kind"] == "exactVersion" ? klaviyo_gem_version(wanted["version"]) : nil
  if ours
    return if klaviyo_requirement_allows?(current, ours)

    theirs = klaviyo_gem_version(current["version"] || current["minimumVersion"])
    if theirs && theirs > ours
      Pod::UI.warn "[Klaviyo] This project's Klaviyo package requirement (#{klaviyo_describe_requirement(current)}) is newer than " \
                   "the #{ours} this SDK uses, so it was left unchanged. Xcode may report a package resolution " \
                   "conflict. Set the requirement to #{ours} under Package Dependencies, or update this SDK."
      return
    end
  end

  pkg.requirement = wanted
  Pod::UI.puts "[Klaviyo] Changed the Klaviyo package requirement to #{klaviyo_describe_requirement(wanted)} " \
               "(was #{klaviyo_describe_requirement(current)}) so the extension matches this SDK."
end

def klaviyo_gem_version(string)
  string && Gem::Version.new(string)
rescue ArgumentError
  nil
end

# True when the requirement would resolve to the given Gem::Version.
def klaviyo_requirement_allows?(requirement, version)
  minimum = klaviyo_gem_version(requirement["minimumVersion"])
  case requirement["kind"]
  when "exactVersion"
    klaviyo_gem_version(requirement["version"]) == version
  when "upToNextMajorVersion"
    !minimum.nil? && version >= minimum && version < Gem::Version.new("#{minimum.segments[0].to_i + 1}")
  when "upToNextMinorVersion"
    !minimum.nil? && version >= minimum &&
      version < Gem::Version.new("#{minimum.segments[0]}.#{minimum.segments[1].to_i + 1}")
  when "versionRange"
    maximum = klaviyo_gem_version(requirement["maximumVersion"])
    !minimum.nil? && !maximum.nil? && version >= minimum && version < maximum
  else
    false
  end
end

def klaviyo_describe_requirement(requirement)
  return "none" if requirement.nil? || requirement.empty?

  value = requirement["version"] || requirement["minimumVersion"] || requirement["branch"] || requirement["revision"]
  "#{requirement["kind"]} #{value}".strip
end
