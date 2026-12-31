'use strict';

const {
  describe: describeRelease,
  newest,
  parseTags,
  parseVersions,
} = require('../update-python-mobile');

const VERSIONS = `# comment
[library]
version = "1.2.0"

[cpython]
version = "3.15.4"

[[bundled]]
name = "certifi"
version = "2026"

[uv]
version = "0.14.0"

[uv.files.macos-aarch64]
url = "https://example.com/uv.whl"
sha256 = "ab"

[artifacts]
"Python.xcframework.zip" = "one"
"python-mobile-cocoapods.zip" = "two"
`;

const POM = `<project>
  <version>1.2.0</version>
  <dependencies>
    <dependency>
      <groupId>org.example</groupId>
      <artifactId>one</artifactId>
      <version>1.0</version>
      <scope>runtime</scope>
    </dependency>
  </dependencies>
</project>`;

test('reads what it needs from versions.toml and the POM', () => {
  expect(
    describeRelease('1.2.0', 'c0ffee', parseVersions(VERSIONS), POM)
  ).toEqual({
    version: '1.2.0',
    commit: 'c0ffee',
    repository: 'https://github.com/unofficialmohit/python-mobile',
    python: '3.15.4',
    pythonSeries: '3.15',
    android: { dependencies: ['org.example:one:1.0'] },
    ios: {
      'Python.xcframework.zip': 'one',
      'python-mobile-cocoapods.zip': 'two',
    },
    uv: {
      version: '0.14.0',
      files: {
        'macos-aarch64': { url: 'https://example.com/uv.whl', sha256: 'ab' },
      },
    },
  });
});

test('refuses a version that is not released yet, which has no checksums', () => {
  const unreleased = VERSIONS.replace('"one"', '""');
  expect(() =>
    describeRelease('1.2.0', 'c0ffee', parseVersions(unreleased), POM)
  ).toThrow('python-mobile 1.2.0 has no checksum for Python.xcframework.zip.');
});

test('finds the commit of a tag, also of one with a message', () => {
  const list = [
    'aaa\trefs/tags/0.1.0',
    'bbb\trefs/tags/0.2.0',
    'ccc\trefs/tags/0.2.0^{}',
    'ddd\trefs/tags/v9',
    '',
  ].join('\n');
  expect([...parseTags(list)]).toEqual([
    ['0.1.0', 'aaa'],
    ['0.2.0', 'ccc'],
  ]);
});

test('compares versions as numbers', () => {
  expect(newest(['0.9.0', '0.10.0', '0.2.11'])).toBe('0.10.0');
});
