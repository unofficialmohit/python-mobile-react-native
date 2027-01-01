'use strict';

/**
 * Downloads what an iOS app needs, during `pod install` or `npx react-native spm`:
 *
 * - `python-mobile`: Python and its Swift API, from one file of python-mobile's release on GitHub.
 * - `python-packages`: the packages in the app's requirements.txt.
 *
 * Usage: node prepare-ios.js <folder of the app's package.json> [<folder for the files>]
 *
 * Without the second folder they go into `ios` of this library, where the podspec expects them.
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const { download } = require('./lib/download');
const main = require('./lib/main');
const settings = require('./lib/settings');
const { pythonMobile } = require('./lib/tools');

const IOS_DIR = path.join(settings.PACKAGE_DIR, 'ios');
const SOURCES = [
  'LICENSE',
  'native/CPythonRuntime',
  'ios/Sources/PythonMobile',
];
const ARTIFACTS = 'build/ios/artifacts';
const STAMP = 'version.json';

async function prepareRuntime(target, { release, checkout } = settings) {
  const stamp = JSON.stringify(checkout ? { checkout } : release.ios);
  const stampFile = path.join(target, STAMP);
  // A copy of the repository can change at any time.
  if (
    !checkout &&
    fs.existsSync(stampFile) &&
    fs.readFileSync(stampFile, 'utf8') === stamp
  )
    return;

  const staging = `${target}.${process.pid}.partial`;
  try {
    fs.rmSync(staging, { recursive: true, force: true });
    fs.mkdirSync(staging, { recursive: true });
    if (checkout) {
      await fromCheckout(checkout, release, staging);
    } else {
      await unpack(release, 'python-mobile-cocoapods.zip', staging);
    }
    fs.writeFileSync(path.join(staging, STAMP), stamp);
    fs.rmSync(target, { recursive: true, force: true });
    fs.renameSync(staging, target);
  } finally {
    fs.rmSync(staging, { recursive: true, force: true });
  }
}

/** Uses the sources of a copy of the repository, and its compiled Python if it has one. */
async function fromCheckout(checkout, release, folder) {
  const framework = `${ARTIFACTS}/Python.xcframework`;
  const isBuilt = fs.existsSync(path.join(checkout, framework));
  for (const name of isBuilt ? [...SOURCES, framework] : SOURCES) {
    fs.cpSync(path.join(checkout, name), path.join(folder, name), {
      recursive: true,
      verbatimSymlinks: true,
    });
  }
  if (!isBuilt) {
    await unpack(
      release,
      'Python.xcframework.zip',
      path.join(folder, ARTIFACTS)
    );
  }
}

async function unpack(release, name, folder) {
  const url = `${release.repository}/releases/download/${release.version}/${name}`;
  const cache = path.join(settings.cacheDir(), 'downloads');
  const archive = await download(url, release.ios[name], cache);
  fs.mkdirSync(folder, { recursive: true });
  run('/usr/bin/unzip', ['-q', archive, '-d', folder]);
}

function run(command, args) {
  const { status, error, stderr } = spawnSync(command, args, {
    encoding: 'utf8',
  });
  if (error || status !== 0) {
    throw new Error(
      `\`${command} ${args[0]}\` failed: ${error?.message ?? stderr.trim()}`
    );
  }
}

/**
 * Creates or updates the frameworks with the app's Python packages.
 *
 * The exact versions are kept next to requirements.txt, because everything here disappears with
 * node_modules.
 */
async function preparePackages(target, app) {
  if (!fs.existsSync(app.requirements)) {
    fs.rmSync(target, { recursive: true, force: true });
    return;
  }
  const output = path.join(target, 'PythonPackages');
  const lock = path.join(output, 'pylock.toml');
  const appLock = path.join(app.projectDir, 'pylock.ios.toml');
  fs.mkdirSync(output, { recursive: true });
  // Relative, because the tools can't read a path with spaces, which a folder above the app may have.
  const relative = path.relative(
    fs.realpathSync(target),
    fs.realpathSync(app.requirements)
  );
  fs.writeFileSync(path.join(target, 'requirements.txt'), `-r ${relative}\n`);
  if (fs.existsSync(appLock)) {
    fs.copyFileSync(appLock, lock);
  } else {
    fs.rmSync(lock, { force: true });
  }
  const minimum = app.minimumIos ? ['--ios', app.minimumIos] : [];
  await pythonMobile(['sync', target, ...minimum]);
  fs.copyFileSync(lock, appLock);
}

if (require.main === module) {
  main(async ([appDir, folder = IOS_DIR]) => {
    await prepareRuntime(path.join(folder, 'python-mobile'));
    await preparePackages(
      path.join(folder, 'python-packages'),
      settings.appSettings(appDir)
    );
  });
}

module.exports = { preparePackages, prepareRuntime };
