require "json"
require "open3"
require "pathname"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

ios_dir = Pathname.new(Pod::Config.instance.installation_root.to_s).realpath
# The folder of the app's package.json, normally the one above `ios`.
app_dir = ios_dir.ascend.find { |folder| folder.join("package.json").file? } || ios_dir.parent
node = ENV["NODE_BINARY"] || "node"
settings, problem, status = Open3.capture3(node, File.join(__dir__, "scripts", "app-settings.js"), app_dir.to_s)
raise "python-mobile-react-native: #{problem.strip}" unless status.success?
modules_dir = Pathname.new(JSON.parse(settings.lines.last)["projectDir"])

# CocoaPods doesn't run `prepare_command` for local pods, and the files have to exist when it looks for them.
unless system(node, File.join(__dir__, "scripts", "prepare-ios.js"), app_dir.to_s)
  raise "python-mobile-react-native: Python for iOS could not be prepared, see the messages above."
end

Pod::Spec.new do |s|
  s.name         = "PythonMobileReactNative"
  s.version      = package["version"]
  s.summary      = package["description"]
  s.homepage     = package["homepage"]
  s.license      = package["license"]
  s.authors      = package["author"]

  s.platforms    = { :ios => min_ios_version_supported }
  s.source       = { :http => "https://registry.npmjs.org/python-mobile-react-native/-/python-mobile-react-native-#{s.version}.tgz" }

  s.swift_versions = ["6.0"]
  s.source_files = "ios/{bridge,module}/*.{h,mm,swift}",
                   "ios/python-mobile/native/CPythonRuntime/**/*.{h,c}",
                   "ios/python-mobile/ios/Sources/PythonMobile/**/*.swift"
  # Swift finds the C functions through this header. The other one is for C++, which Swift can't read.
  s.public_header_files = "ios/python-mobile/native/CPythonRuntime/include/*.h"
  s.private_header_files = "ios/module/*.h"
  s.vendored_frameworks = "ios/python-mobile/build/ios/artifacts/Python.xcframework",
                          "ios/python-packages/PythonPackages/Frameworks/*.xcframework"

  s.user_target_xcconfig = {
    # For the build phase in react-native.config.js, which Xcode's script sandbox would stop.
    "ENABLE_USER_SCRIPT_SANDBOXING" => "NO",
    "PYTHON_MOBILE_PACKAGE_DIR" => "$(PODS_ROOT)/../#{Pathname.new(__dir__).realpath.relative_path_from(ios_dir)}",
    "PYTHON_MOBILE_PROJECT_DIR" => "$(PODS_ROOT)/../#{modules_dir.relative_path_from(ios_dir)}",
  }

  install_modules_dependencies(s)
end
