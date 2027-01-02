'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { isModuleNamespaceObject } = require('node:util/types');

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

/** Where the settings can be, next to the app's package.json. */
const CONFIG_FILES = ['ts', 'mts', 'cts', 'js', 'mjs', 'cjs'].map(
  (ending) => `python-mobile.config.${ending}`
);

const isText = (value) => typeof value === 'string' && value !== '';
const TEXT = [isText, 'a text'];
const TRUE_OR_FALSE = [(value) => typeof value === 'boolean', 'true or false'];
/** What each setting has to be. config.d.ts says what it does. */
const SETTINGS = {
  'projectDir': TEXT,
  'exclude': [
    (value) => Array.isArray(value) && value.every(isText),
    'a list of texts',
  ],
  'sources': TRUE_OR_FALSE,
  'developerTools': TRUE_OR_FALSE,
  'ios': [isObject, 'an object'],
  'ios.minimumVersion': [
    (value) => isText(value) && /^\d+(\.\d+)*$/.test(value),
    'a text such as "17.0"',
  ],
};

/** Reads the app's settings from python-mobile.config.ts, or from `python-mobile` in its package.json. */
function appSettings(folder) {
  const appDir = path.resolve(folder);
  const packageJson = path.join(appDir, 'package.json');
  const inPackageJson = fs.existsSync(packageJson)
    ? JSON.parse(fs.readFileSync(packageJson, 'utf8'))['python-mobile']
    : undefined;
  const places = CONFIG_FILES.filter((name) =>
    fs.existsSync(path.join(appDir, name))
  );
  if (inPackageJson !== undefined) places.push('package.json');
  if (places.length > 1) {
    throw new Error(
      `The settings are in ${places.join(' and in ')}. Keep only one of them.`
    );
  }
  const [place] = places;
  const settings =
    place === undefined
      ? {}
      : place === 'package.json'
        ? inPackageJson
        : load(path.join(appDir, place));
  check(settings, place);

  const projectDir = path.resolve(appDir, settings.projectDir ?? 'python');
  return {
    projectDir,
    requirements: path.join(projectDir, 'requirements.txt'),
    minimumIos: settings.ios?.minimumVersion,
    exclude: settings.exclude ?? [],
    sources: settings.sources ?? true,
    developerTools: settings.developerTools ?? true,
  };
}

function load(file) {
  const name = path.basename(file);
  if (/ts$/.test(name) && !process.features.typescript) {
    throw new Error(
      `${name} needs Node.js 22.18 or later, and this is ${process.version}. Update it, or write the settings in ` +
        'JavaScript, as python-mobile.config.js.'
    );
  }
  const content = require(file);
  if (!isModuleNamespaceObject(content)) return content;
  if (content.default === undefined) {
    throw new Error(
      `${name} exports no settings. It needs: export default defineConfig({ … })`
    );
  }
  return content.default;
}

function check(settings, place, prefix = '') {
  if (!isObject(settings))
    throw new Error(`The settings in ${place} have to be an object.`);
  for (const [key, value] of Object.entries(settings)) {
    const name = prefix + key;
    if (!Object.hasOwn(SETTINGS, name)) {
      throw new Error(
        `${place} has an unknown setting: ${name}. Known are: ${Object.keys(SETTINGS).join(', ')}`
      );
    }
    if (value === undefined) continue;
    const [isRight, description] = SETTINGS[name];
    if (!isRight(value))
      throw new Error(`${name} in ${place} has to be ${description}.`);
    if (isObject(value)) check(value, place, `${name}.`);
  }
}

function isObject(value) {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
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

module.exports = {
  CONFIG_FILES,
  PACKAGE_DIR,
  appSettings,
  cacheDir,
  checkout,
  release,
};
