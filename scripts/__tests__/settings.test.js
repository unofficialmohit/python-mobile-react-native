'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { PACKAGE_DIR } = require('../lib/settings');

let app;

beforeEach(() => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "an app's folder "));
  app = fs.realpathSync(folder);
  // As in an app that has installed this library.
  fs.mkdirSync(path.join(app, 'node_modules'));
  fs.symlinkSync(
    PACKAGE_DIR,
    path.join(app, 'node_modules/python-mobile-react-native')
  );
});

afterEach(() => fs.rmSync(app, { recursive: true, force: true }));

const write = (name, text) => fs.writeFileSync(path.join(app, name), text);
const inPackageJson = (settings) =>
  write('package.json', JSON.stringify({ 'python-mobile': settings }));

/** Runs the script like Gradle and the podspec do, because Jest would load the files in its own way. */
function read() {
  const { stdout, stderr } = spawnSync(
    process.execPath,
    [path.join(PACKAGE_DIR, 'scripts/app-settings.js'), app],
    { encoding: 'utf8' }
  );
  const error = stderr.split('\n').find((line) => line.startsWith('error: '));
  return error ?? JSON.parse(stdout.trimEnd().split('\n').at(-1));
}

const DEFAULTS = {
  exclude: [],
  sources: true,
  developerTools: true,
};
const places = (folder) => ({
  projectDir: path.join(app, folder),
  requirements: path.join(app, folder, 'requirements.txt'),
});

it.each([
  ['no package.json', () => {}],
  ['no settings', () => write('package.json', '{}')],
  ['empty settings', () => inPackageJson({})],
])('uses the defaults with %s', (_, prepare) => {
  prepare();
  expect(read()).toEqual({ ...DEFAULTS, ...places('python') });
});

const SETTINGS = `{
  projectDir: 'src/python',
  exclude: ['**/tests', 'twisted/conch'],
  sources: false,
  developerTools: false,
  ios: { minimumVersion: '17.0' },
}`;

it.each([
  [
    'python-mobile.config.ts',
    `import { defineConfig, type PythonMobileConfig } from 'python-mobile-react-native/config';
     const config: PythonMobileConfig = ${SETTINGS};
     console.log('a message');
     export default defineConfig(config);`,
  ],
  [
    'python-mobile.config.mjs',
    `import { defineConfig } from 'python-mobile-react-native/config';
     export default defineConfig(${SETTINGS});`,
  ],
  ['python-mobile.config.js', `module.exports = ${SETTINGS};`],
  ['python-mobile.config.js', `export default ${SETTINGS};`],
])('reads %s', (name, text) => {
  write('package.json', '{}');
  write(name, text);
  expect(read()).toEqual({
    ...places('src/python'),
    minimumIos: '17.0',
    exclude: ['**/tests', 'twisted/conch'],
    sources: false,
    developerTools: false,
  });
});

it('reads the settings in package.json', () => {
  inPackageJson({ exclude: ['aiohttp'], ios: { minimumVersion: '17' } });
  expect(read()).toEqual({
    ...DEFAULTS,
    ...places('python'),
    minimumIos: '17',
    exclude: ['aiohttp'],
  });
});

it('refuses settings in two places', () => {
  inPackageJson({});
  write('python-mobile.config.js', 'module.exports = {};');
  expect(read()).toBe(
    'error: [python-mobile] The settings are in python-mobile.config.js and in package.json. Keep only one of them.'
  );
});

it.each([
  [{ excludes: [] }, 'package.json has an unknown setting: excludes.'],
  [{ ios: { minimum: '17.0' } }, 'unknown setting: ios.minimum.'],
  [{ constructor: {} }, 'unknown setting: constructor.'],
  [{ exclude: '**/tests' }, 'exclude in package.json has to be a list'],
  [{ exclude: [1] }, 'exclude in package.json has to be a list'],
  [{ sources: 'false' }, 'sources in package.json has to be true or false.'],
  [{ projectDir: null }, 'projectDir in package.json has to be a text.'],
  [{ ios: [] }, 'ios in package.json has to be an object.'],
  [{ ios: { minimumVersion: 17 } }, 'has to be a text such as "17.0".'],
  [[], 'The settings in package.json have to be an object.'],
])('explains what is wrong with %j', (settings, message) => {
  inPackageJson(settings);
  expect(read()).toContain(message);
});

it('explains that a file exports nothing', () => {
  write('python-mobile.config.ts', 'export const sources = false;');
  expect(read()).toContain('python-mobile.config.ts exports no settings.');
});
