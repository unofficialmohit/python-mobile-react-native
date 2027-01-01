'use strict';

/**
 * Moves this repository to another version of React Native, for a release that says it works with it.
 *
 * Usage: node update-react-native.js            prints the newest version if it's newer than the one here
 *        node update-react-native.js <version>  changes the files, and prints the next version of this
 *                                               library. yarn.lock needs `yarn install` afterwards
 */
const fs = require('node:fs');
const path = require('node:path');

const main = require('./lib/main');
const { PACKAGE_DIR } = require('./lib/settings');

const REGISTRY = 'https://registry.npmjs.org/react-native';
/** Yarn refuses packages that are less than a day old. Those of React Native get published one by one. */
const HOURS = 25;
const TESTED = /(Tested with )\d+\.\d+/;

async function load() {
  const response = await fetch(REGISTRY, {
    signal: AbortSignal.timeout(60_000),
  });
  if (!response.ok) throw new Error(`${REGISTRY} answered ${response.status}.`);
  return response.json();
}

function isNewer(version, other) {
  const [left, right] = [version, other].map((text) =>
    text.split('.').map(Number)
  );
  const place = left.findIndex((number, index) => number !== right[index]);
  return place !== -1 && left[place] > right[place];
}

/** Returns the newest version if this repository should move to it now. */
function newVersion(registry, current, now = Date.now()) {
  const { latest } = registry['dist-tags'];
  if (!/^\d+\.\d+\.\d+$/.test(latest) || !isNewer(latest, current)) return;
  const age = now - Date.parse(registry.time[latest]);
  return age >= HOURS * 3_600_000 ? latest : undefined;
}

/** Changes the packages of React Native, which all have its version, and React to the one it's made for. */
function setVersions(manifest, current, version, react) {
  for (const packages of [manifest.dependencies, manifest.devDependencies]) {
    for (const [name, range] of Object.entries(packages ?? {})) {
      if (name === 'react') packages[name] = react;
      else if (/^(@react-native\/.*|react-native)$/.test(name)) {
        if (range === current) packages[name] = version;
      }
    }
  }
}

function addToChangelog(text, version, line) {
  const unreleased = '## Unreleased\n\n';
  // Everything that is on main becomes a part of the release.
  if (text.includes(unreleased))
    return text.replace(unreleased, () => `## ${version}\n\n${line}\n`);
  return text.replace('\n## ', () => `\n## ${version}\n\n${line}\n\n## `);
}

function update(registry, version, folder = PACKAGE_DIR) {
  const range = registry.versions[version]?.peerDependencies.react;
  const react = range?.match(/^\^?(\d+\.\d+\.\d+)$/)?.[1];
  if (!react) {
    throw new Error(
      range
        ? `React Native ${version} needs React ${range}, which names no single version.`
        : `React Native has no version ${version}.`
    );
  }
  const change = (name, edit) => {
    const file = path.join(folder, name);
    fs.writeFileSync(file, edit(fs.readFileSync(file, 'utf8')));
  };
  let next;
  let current;
  change('package.json', (text) => {
    const manifest = JSON.parse(text);
    const [major, minor, patch] = manifest.version.split('.').map(Number);
    next = manifest.version = `${major}.${minor}.${patch + 1}`;
    current = manifest.devDependencies['react-native'];
    setVersions(manifest, current, version, react);
    return `${JSON.stringify(manifest, null, 2)}\n`;
  });
  change('example/package.json', (text) => {
    const manifest = JSON.parse(text);
    setVersions(manifest, current, version, react);
    return `${JSON.stringify(manifest, null, 2)}\n`;
  });
  const series = version.split('.').slice(0, 2).join('.');
  change('README.md', (text) => text.replace(TESTED, `$1${series}`));
  change('CHANGELOG.md', (text) =>
    addToChangelog(text, next, `- Tested with React Native ${version}.`)
  );
  return next;
}

if (require.main === module) {
  main(async ([wanted]) => {
    const registry = await load();
    const { devDependencies } = require('../package.json');
    const result = wanted
      ? update(registry, wanted)
      : newVersion(registry, devDependencies['react-native']);
    if (result) console.log(result);
  });
}

module.exports = { TESTED, newVersion, update };
