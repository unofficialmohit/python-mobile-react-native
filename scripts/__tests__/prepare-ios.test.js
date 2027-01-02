'use strict';

const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { PACKAGE_DIR } = require('../lib/settings');

let folder;
const at = (...names) => path.join(folder, ...names);
const write = (name, text) => {
  fs.mkdirSync(path.dirname(at(name)), { recursive: true });
  fs.writeFileSync(at(name), text);
};

beforeEach(() => {
  folder = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'an app ')));
  write('app/python/requirements.txt', 'requests\n');
  // A copy of python-mobile that has been built, and a uv that only writes down what it should run.
  write('python-mobile/LICENSE', '');
  write('python-mobile/native/CPythonRuntime/start.c', '');
  write('python-mobile/ios/Sources/PythonMobile/Python.swift', '');
  write(
    'python-mobile/build/ios/artifacts/Python.xcframework/Info.plist',
    'Python'
  );
  write(
    'uv',
    `#!/bin/sh\nprintf '%s\\n' "$*" | sed 's/.* python-mobile //' >> '${at('commands')}'\n`
  );
  fs.chmodSync(at('uv'), 0o755);
});

afterEach(() => fs.rmSync(folder, { recursive: true, force: true }));

/** Returns the commands of python-mobile that it ran. */
function prepare(settings) {
  write('app/package.json', JSON.stringify({ 'python-mobile': settings }));
  fs.rmSync(at('commands'), { force: true });
  const { status, stderr } = spawnSync(
    process.execPath,
    [path.join(PACKAGE_DIR, 'scripts/prepare-ios.js'), at('app'), at('ios')],
    {
      encoding: 'utf8',
      env: {
        ...process.env,
        PYTHON_MOBILE_DIR: at('python-mobile'),
        PYTHON_MOBILE_UV: at('uv'),
      },
    }
  );
  expect({ status, stderr }).toEqual({ status: 0, stderr: '' });
  return fs.existsSync(at('commands'))
    ? fs.readFileSync(at('commands'), 'utf8').trim().split('\n')
    : [];
}

const SYNC = () =>
  `sync ${at('app/python')} --output ${at('ios/python-packages')} --lock-file ${at('app/python/pylock.ios.toml')}`;

it('leaves nothing out by default', () => {
  expect(prepare({})).toEqual([SYNC()]);
  const python = 'python-mobile/build/ios/artifacts/Python.xcframework';
  expect(fs.readdirSync(at('ios', python))).toEqual(['Info.plist']);
});

it('passes the settings on', () => {
  const [slim, sync, ...others] = prepare({
    exclude: ['**/tests', 'aiohttp'],
    sources: false,
    developerTools: false,
    ios: { minimumVersion: '17.0' },
  });
  expect(slim).toMatch(
    /^slim-python .*Python\.xcframework --no-sources --no-developer-tools$/
  );
  expect(sync).toBe(
    `${SYNC()} --ios 17.0 --exclude=**/tests --exclude=aiohttp --no-sources`
  );
  expect(others).toEqual([]);
});

it('makes only Python itself smaller without requirements.txt', () => {
  fs.rmSync(at('app/python/requirements.txt'));
  expect(prepare({ developerTools: false })).toEqual([
    expect.stringMatching(
      /^slim-python .*Python\.xcframework --no-developer-tools$/
    ),
  ]);
});
