'use strict';

/**
 * Adds this library to an app that uses the Swift Package Manager in place of CocoaPods. React Native
 * (0.88 or later) finds this file through `swiftpmConfig` in package.json, and calls it during
 * `npx react-native spm` as well as in Xcode builds after a change of the app's dependencies.
 *
 * It creates a Swift package in the app's folder for generated files, because it needs the app's Python
 * packages and its React Native:
 *
 *   ios/build/generated/autolinking/PythonMobileReactNative/
 *   ├── Package.swift
 *   ├── environment.sh     where the app and this library are, for the build phase
 *   ├── library            a link to `ios` of this library
 *   ├── prepared/          copies of the files that decided what was prepared
 *   ├── python-mobile/     see prepare-ios.js
 *   └── python-packages/
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { CONFIG_FILES, PACKAGE_DIR, appSettings } = require('./lib/settings');

const NAME = 'PythonMobileReactNative';
const PYTHON = 'python-mobile/build/ios/artifacts/Python.xcframework';
const PACKAGES = 'python-packages/PythonPackages';

// Becomes a part of the app's project file, which people commit. So it has no paths of this computer.
const BUILD_PHASE = `set -e
. "$SRCROOT/build/generated/autolinking/${NAME}/environment.sh"
/bin/sh "$PYTHON_MOBILE_PACKAGE_DIR/scripts/ios-spm-phase.sh"
`;

module.exports = function plugin({ projectRoot, outputDir, react }) {
  if (!react) throw new Error('React Native for SwiftPM was not found.');
  const folder = path.join(outputDir, NAME);
  const app = appSettings(projectRoot);
  // Xcode has read the packages before it calls this, so new files would be mixed with old ones. The
  // build phase names the command to run if something has changed.
  const isBuilding = process.env.XCODE_VERSION_ACTUAL !== undefined;
  if (!isBuilding || !isPrepared(folder)) prepare(folder, projectRoot, app);

  link(path.join(PACKAGE_DIR, 'ios'), path.join(folder, 'library'));
  write(
    path.join(folder, 'environment.sh'),
    environment(folder, projectRoot, app)
  );
  write(path.join(folder, 'Package.swift'), manifest(folder, outputDir, react));

  const dependencies = [{ name: NAME, path: NAME }];
  // A requirements.txt without any package creates none.
  if (fs.existsSync(path.join(folder, PACKAGES, 'Package.swift')))
    dependencies.push({ name: 'PythonPackages', path: `${NAME}/${PACKAGES}` });
  return {
    packageDependencies: dependencies,
    productDependencies: dependencies.map(({ name }) => ({
      name,
      package: name,
    })),
    scriptPhases: [
      {
        id: 'python-mobile-react-native/copy-modules',
        name: '[python-mobile] Copy Python modules',
        script: BUILD_PHASE,
        position: 'end',
        alwaysOutOfDate: true,
      },
    ],
  };
};

/** The files that decide what has to be prepared. The build phase compares them with their copies. */
function inputs(projectRoot, app) {
  const settings = ['package.json', ...CONFIG_FILES].map((name) => [
    name,
    path.join(projectRoot, name),
  ]);
  return {
    ...Object.fromEntries(settings),
    'python-mobile.json': path.join(PACKAGE_DIR, 'python-mobile.json'),
    'requirements.txt': app.requirements,
    'pylock.ios.toml': path.join(app.projectDir, 'pylock.ios.toml'),
  };
}

function isPrepared(folder) {
  return fs.existsSync(path.join(folder, 'prepared', 'python-mobile.json'));
}

function prepare(folder, projectRoot, app) {
  const copies = path.join(folder, 'prepared');
  fs.rmSync(copies, { recursive: true, force: true });
  // React Native doesn't wait for a promise.
  const { status, error } = spawnSync(
    process.execPath,
    [path.join(__dirname, 'prepare-ios.js'), projectRoot, folder],
    { stdio: 'inherit' }
  );
  if (error) throw error;
  if (status !== 0) {
    throw new Error(
      'Python for iOS could not be prepared, see the messages above.'
    );
  }
  const partial = `${copies}.partial`;
  fs.rmSync(partial, { recursive: true, force: true });
  fs.mkdirSync(partial, { recursive: true });
  for (const [name, file] of Object.entries(inputs(projectRoot, app))) {
    if (fs.existsSync(file)) fs.copyFileSync(file, path.join(partial, name));
  }
  fs.renameSync(partial, copies);
}

function manifest(folder, outputDir, react) {
  const local = (target) =>
    path.relative(folder, target).split(path.sep).join('/');
  const { packageRef, products } = react;
  const packages = new Map([
    [
      packageRef.name,
      packageRef.path
        ? `.package(name: "${packageRef.name}", path: "${local(packageRef.path)}")`
        : `.package(url: "${packageRef.url}", exact: "${packageRef.version}")`,
    ],
  ]);
  // The package with the code that React Native generates for this app.
  for (const product of products) {
    if (!packages.has(product.package)) {
      const generated = local(path.join(outputDir, '..', 'ios'));
      packages.set(
        product.package,
        `.package(name: "${product.package}", path: "${generated}")`
      );
    }
  }
  const reactProducts = products.map(
    (product) =>
      `.product(name: "${product.name}", package: "${product.package}")`
  );
  return `// swift-tools-version: 6.0
// Generated by python-mobile-react-native. Do not edit: \`npx react-native spm update\` replaces it.
import PackageDescription

let package = Package(
  name: "${NAME}",
  platforms: [.iOS(.v15)],
  products: [.library(name: "${NAME}", targets: ["RNPythonMobile"])],
  dependencies: [
    ${[...packages.values()].join(',\n    ')},
  ],
  targets: [
    .binaryTarget(name: "Python", path: "${PYTHON}"),
    .target(
      name: "CPythonRuntime",
      dependencies: ["Python"],
      path: "python-mobile/native/CPythonRuntime"
    ),
    .target(
      name: "PythonMobile",
      dependencies: ["CPythonRuntime"],
      path: "python-mobile/ios/Sources/PythonMobile"
    ),
    .target(
      name: "PythonMobileBridge",
      dependencies: ["PythonMobile"],
      path: "library/bridge"
    ),
    .target(
      name: "RNPythonMobile",
      dependencies: [
        "PythonMobileBridge",
        ${reactProducts.join(',\n        ')},
      ],
      path: "library/module",
      publicHeadersPath: ".",
      // The same as in React Native, whose C++ classes depend on them.
      cxxSettings: [
        .define("DEBUG", .when(configuration: .debug)),
        .define("NDEBUG", .when(configuration: .release)),
      ]
    ),
  ],
  cxxLanguageStandard: .cxx20
)
`;
}

function environment(folder, projectRoot, app) {
  const quote = (text) => `'${text.replaceAll("'", "'\\''")}'`;
  return `# Generated by python-mobile-react-native, for the build phase that copies the Python modules.
export PYTHON_MOBILE_PACKAGE_DIR=${quote(PACKAGE_DIR)}
export PYTHON_MOBILE_APP_DIR=${quote(projectRoot)}
export PYTHON_MOBILE_PROJECT_DIR=${quote(app.projectDir)}
export PYTHON_MOBILE_PREPARED_DIR=${quote(path.join(folder, 'prepared'))}
`;
}

/** Leaves a file alone that is right already, because Xcode reads a changed package again. */
function write(file, text) {
  if (fs.existsSync(file) && fs.readFileSync(file, 'utf8') === text) return;
  fs.writeFileSync(file, text);
}

function link(target, file) {
  const current = fs.lstatSync(file, { throwIfNoEntry: false });
  if (current?.isSymbolicLink() && fs.readlinkSync(file) === target) return;
  fs.rmSync(file, { recursive: true, force: true });
  fs.symlinkSync(target, file);
}
