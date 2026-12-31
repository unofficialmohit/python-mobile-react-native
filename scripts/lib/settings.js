'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const PACKAGE_DIR = path.join(__dirname, '..', '..');

/** The version of python-mobile that this package uses, with the checksums of its files. */
const release = JSON.parse(
  fs.readFileSync(path.join(PACKAGE_DIR, 'python-mobile.json'), 'utf8')
);

/**
 * A copy of the repository python-mobile to use instead of the release, to test its changes. Its
 * docs/DEVELOPMENT.md says how to build what this needs.
 */
const checkout = process.env.PYTHON_MOBILE_DIR
  ? path.resolve(process.env.PYTHON_MOBILE_DIR)
  : undefined;

/** Reads the settings in `python-mobile` of the app's package.json. */
function appSettings(appDir) {
  const file = path.join(appDir, 'package.json');
  const settings = fs.existsSync(file)
    ? (JSON.parse(fs.readFileSync(file, 'utf8'))['python-mobile'] ?? {})
    : {};
  const projectDir = path.resolve(appDir, settings.projectDir ?? 'python');
  return {
    projectDir,
    requirements: path.join(projectDir, 'requirements.txt'),
    minimumIos: settings.ios?.minimumVersion,
  };
}

/** Where downloads stay, so that a new `node_modules` doesn't need them again. */
function cacheDir() {
  const caches =
    process.platform === 'darwin'
      ? path.join(os.homedir(), 'Library', 'Caches')
      : process.platform === 'win32'
        ? (process.env.LOCALAPPDATA ?? os.tmpdir())
        : process.env.XDG_CACHE_HOME || path.join(os.homedir(), '.cache');
  return path.join(caches, 'python-mobile-react-native');
}

module.exports = { PACKAGE_DIR, appSettings, cacheDir, checkout, release };
