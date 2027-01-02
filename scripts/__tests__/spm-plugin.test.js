'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

// React Native's own side of the contract, so that a change there shows here.
const {
  discoverPlugins,
  invokePlugins,
  // eslint-disable-next-line @react-native/no-deep-imports
} = require('react-native/scripts/spm/autolinking-plugins');

const { PACKAGE_DIR } = require('../lib/settings');

const LOCAL_REACT = (appRoot) => ({
  packageRef: {
    name: 'ReactNative',
    path: path.join(appRoot, 'build/xcframeworks'),
  },
  products: [
    { name: 'ReactHeaders', package: 'ReactNative' },
    { name: 'ReactAppHeaders', package: 'React-GeneratedCode' },
  ],
});

let projectRoot;
let appRoot;
let outputDir;
let generated;
let xcode;

const write = (file, text) => {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, text);
};
const read = (name) => fs.readFileSync(path.join(generated, name), 'utf8');

beforeEach(() => {
  // With a quote and a space, which shells treat in their own way.
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "an app's folder "));
  projectRoot = fs.realpathSync(folder);
  appRoot = path.join(projectRoot, 'ios');
  outputDir = path.join(appRoot, 'build/generated/autolinking');
  generated = path.join(outputDir, 'PythonMobileReactNative');
  write(path.join(projectRoot, 'package.json'), '{}');
  write(path.join(projectRoot, 'python/requirements.txt'), 'requests\n');
  write(path.join(projectRoot, 'python/greetings.py'), 'x = 1\n');
  // What an earlier run has prepared. As in Xcode, the plugin then downloads nothing.
  for (const [name, file] of [
    ['python-mobile.json', path.join(PACKAGE_DIR, 'python-mobile.json')],
    ['requirements.txt', path.join(projectRoot, 'python/requirements.txt')],
  ])
    write(path.join(generated, 'prepared', name), fs.readFileSync(file));
  xcode = process.env.XCODE_VERSION_ACTUAL;
  process.env.XCODE_VERSION_ACTUAL = '2700';
});

afterEach(() => {
  if (xcode === undefined) delete process.env.XCODE_VERSION_ACTUAL;
  else process.env.XCODE_VERSION_ACTUAL = xcode;
  fs.rmSync(projectRoot, { recursive: true, force: true });
});

function run(react = LOCAL_REACT(appRoot)) {
  const name = 'python-mobile-react-native';
  const plugins = discoverPlugins([{ name, root: PACKAGE_DIR }], () => null);
  expect(plugins).toHaveLength(1);
  return invokePlugins(plugins, { appRoot, projectRoot, outputDir, react });
}

/** Runs the build phase as Xcode does. */
function build(script, settings = {}) {
  const { status, stdout, stderr } = spawnSync('/bin/bash', ['-c', script], {
    encoding: 'utf8',
    env: {
      PATH: process.env.PATH,
      SRCROOT: appRoot,
      TARGET_BUILD_DIR: path.join(projectRoot, 'products'),
      UNLOCALIZED_RESOURCES_FOLDER_PATH: 'App.app',
      ...settings,
    },
  });
  return { status, output: stdout + stderr };
}

describe('the package', () => {
  it('is added to the app', () => {
    const result = run();
    expect(result.packageDependencies).toEqual([
      { name: 'PythonMobileReactNative', path: 'PythonMobileReactNative' },
    ]);
    expect(result.productDependencies).toEqual([
      { name: 'PythonMobileReactNative', package: 'PythonMobileReactNative' },
    ]);
    expect(fs.realpathSync(path.join(generated, 'library'))).toBe(
      fs.realpathSync(path.join(PACKAGE_DIR, 'ios'))
    );
  });

  it('comes with the Python packages of the app', () => {
    const packages = 'python-packages/PythonPackages';
    write(path.join(generated, packages, 'Package.swift'), '');
    const result = run();
    expect(result.packageDependencies[1]).toEqual({
      name: 'PythonPackages',
      path: `PythonMobileReactNative/${packages}`,
    });
    expect(result.productDependencies[1]).toEqual({
      name: 'PythonPackages',
      package: 'PythonPackages',
    });
  });

  it("uses the app's React Native", () => {
    run();
    const text = read('Package.swift');
    expect(text).toMatch(/^\/\/ swift-tools-version: 6\.0\n/);
    expect(text).toContain(
      '.package(name: "ReactNative", path: "../../../xcframeworks")'
    );
    expect(text).toContain(
      '.package(name: "React-GeneratedCode", path: "../../ios")'
    );
    expect(text).toContain(
      '.product(name: "ReactAppHeaders", package: "React-GeneratedCode")'
    );
  });

  it('uses a React Native that is a package of its own', () => {
    const url = 'https://example.com/react-native.git';
    run({
      packageRef: { name: 'react-native', url, version: '0.89.1' },
      products: [{ name: 'ReactHeaders', package: 'react-native' }],
    });
    expect(read('Package.swift')).toContain(
      `.package(url: "${url}", exact: "0.89.1")`
    );
  });

  it('stays untouched if nothing has changed', () => {
    run();
    const file = path.join(generated, 'Package.swift');
    fs.utimesSync(file, 1, 1);
    run();
    expect(fs.statSync(file).mtimeMs).toBe(1000);
  });
});

describe('the build phase', () => {
  const script = () => {
    const { scriptPhases } = run();
    expect(scriptPhases).toHaveLength(1);
    return scriptPhases[0].script;
  };

  it('has no paths of this computer, because it gets committed', () => {
    expect(script()).not.toContain(projectRoot);
    expect(script()).not.toContain(PACKAGE_DIR);
  });

  it('copies the modules of the app and of this library', () => {
    expect(build(script())).toEqual({ status: 0, output: '' });
    const target = path.join(projectRoot, 'products/App.app/python');
    expect(fs.readdirSync(target).sort()).toEqual([
      'greetings.py',
      'python_mobile_react_native.py',
    ]);
  });

  it.each([
    ['changed', (file) => fs.writeFileSync(file, 'numpy\n')],
    ['removed', (file) => fs.rmSync(file)],
  ])('stops if requirements.txt was %s', (_, change) => {
    change(path.join(projectRoot, 'python/requirements.txt'));
    const { status, output } = build(script());
    expect(status).toBe(1);
    expect(output).toMatch(/^error: .*requirements\.txt has changed/);
    expect(output).toContain('npx react-native spm update');
  });

  it('stops if others have added versions', () => {
    write(path.join(projectRoot, 'python/pylock.ios.toml'), 'new');
    expect(build(script()).output).toContain('pylock.ios.toml has changed');
  });

  it('stops if the settings were added in a file', () => {
    write(path.join(projectRoot, 'python-mobile.config.js'), '');
    expect(build(script()).output).toMatch(
      /^error: .*python-mobile\.config\.js has changed/
    );
  });

  // plutil, which reads package.json there, exists only on a Mac.
  const onMac = process.platform === 'darwin' ? it : it.skip;
  onMac('stops only if the settings for Python in package.json changed', () => {
    const file = path.join(projectRoot, 'package.json');
    const change = (content) => write(file, JSON.stringify(content));
    change({ 'name': 'app', 'python-mobile': { sources: false } });
    write(path.join(generated, 'prepared/package.json'), fs.readFileSync(file));
    change({ 'python-mobile': { sources: false }, 'version': '2.0.0' });
    expect(build(script())).toEqual({ status: 0, output: '' });
    change({ 'python-mobile': { sources: true } });
    expect(build(script()).output).toMatch(
      /^error: `python-mobile` in .*package\.json has changed/
    );
  });

  it("explains that it can't run in the sandbox", () => {
    const { status, output } = build(script(), {
      ENABLE_USER_SCRIPT_SANDBOXING: 'YES',
    });
    expect(status).toBe(1);
    expect(output).toContain('User Script Sandboxing');
  });
});
