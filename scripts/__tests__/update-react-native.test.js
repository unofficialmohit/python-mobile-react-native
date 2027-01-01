'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { TESTED, newVersion, update } = require('../update-react-native');

const registry = {
  'dist-tags': { latest: '0.100.0', next: '0.101.0-rc.0' },
  'time': { '0.100.0': '2027-03-01T12:00:00.000Z' },
  'versions': {
    '0.100.0': { peerDependencies: { react: '^19.9.0' } },
    '0.102.0': { peerDependencies: { react: '^19.9.0 || ^20.0.0' } },
  },
};

describe('newVersion', () => {
  const later = Date.parse('2027-03-02T13:00:00.000Z');

  it('compares versions as numbers', () => {
    expect(newVersion(registry, '0.99.3', later)).toBe('0.100.0');
    expect(newVersion(registry, '0.100.0', later)).toBeUndefined();
    expect(newVersion(registry, '0.100.1', later)).toBeUndefined();
  });

  it('waits until Yarn accepts the version', () => {
    expect(newVersion(registry, '0.99.3', later - 1)).toBeUndefined();
  });

  it('ignores a version that is not final', () => {
    const early = { ...registry, 'dist-tags': { latest: '0.101.0-rc.0' } };
    expect(newVersion(early, '0.99.3', later)).toBeUndefined();
  });
});

describe('update', () => {
  let folder;
  const read = (name) => fs.readFileSync(path.join(folder, name), 'utf8');
  const write = (name, text) => fs.writeFileSync(path.join(folder, name), text);

  beforeEach(() => {
    folder = fs.mkdtempSync(path.join(os.tmpdir(), 'update-'));
    fs.mkdirSync(path.join(folder, 'example'));
    const devDependencies = {
      '@react-native/babel-preset': '0.99.3',
      '@react-native/other': '^1.0.0',
      '@types/react': '^19.2.0',
      'react': '19.8.0',
      'react-native': '0.99.3',
      'react-native-builder-bob': '0.99.3',
    };
    const peerDependencies = { 'react': '*', 'react-native': '>=0.80.0' };
    write(
      'package.json',
      JSON.stringify({ version: '1.2.9', devDependencies, peerDependencies })
    );
    write(
      'example/package.json',
      JSON.stringify({
        version: '0.0.1',
        dependencies: { 'react': '19.8.0', 'react-native': '0.99.3' },
      })
    );
    write('README.md', 'Needs 0.80 or later. Tested with 0.99 |\n');
    write('CHANGELOG.md', '# Changelog\n\n## 1.2.9\n\n- Older.\n');
  });

  afterEach(() => fs.rmSync(folder, { recursive: true }));

  it('changes every file that names the version', () => {
    expect(update(registry, '0.100.0', folder)).toBe('1.2.10');
    expect(JSON.parse(read('package.json'))).toEqual({
      version: '1.2.10',
      devDependencies: {
        '@react-native/babel-preset': '0.100.0',
        '@react-native/other': '^1.0.0',
        '@types/react': '^19.2.0',
        'react': '19.9.0',
        'react-native': '0.100.0',
        'react-native-builder-bob': '0.99.3',
      },
      peerDependencies: { 'react': '*', 'react-native': '>=0.80.0' },
    });
    expect(JSON.parse(read('example/package.json'))).toEqual({
      version: '0.0.1',
      dependencies: { 'react': '19.9.0', 'react-native': '0.100.0' },
    });
    expect(read('README.md')).toBe(
      'Needs 0.80 or later. Tested with 0.100 |\n'
    );
    expect(read('CHANGELOG.md')).toBe(
      '# Changelog\n\n## 1.2.10\n\n- Tested with React Native 0.100.0.\n\n## 1.2.9\n\n- Older.\n'
    );
  });

  it('releases what the changelog lists as unreleased', () => {
    write(
      'CHANGELOG.md',
      '# Changelog\n\n## Unreleased\n\n- News.\n\n## 1.2.9\n\n- Older.\n'
    );
    update(registry, '0.100.0', folder);
    expect(read('CHANGELOG.md')).toBe(
      '# Changelog\n\n## 1.2.10\n\n- Tested with React Native 0.100.0.\n- News.\n\n## 1.2.9\n\n- Older.\n'
    );
  });

  it('changes nothing if it does not know which React to use', () => {
    const before = read('package.json');
    expect(() => update(registry, '0.101.0', folder)).toThrow(
      'React Native has no version 0.101.0.'
    );
    expect(() => update(registry, '0.102.0', folder)).toThrow(
      'needs React ^19.9.0 || ^20.0.0'
    );
    expect(read('package.json')).toBe(before);
  });
});

it('finds the version in the README', () => {
  const readme = path.join(__dirname, '..', '..', 'README.md');
  expect(fs.readFileSync(readme, 'utf8')).toMatch(TESTED);
});
