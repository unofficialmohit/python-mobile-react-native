'use strict';

/**
 * Writes python-mobile.json for a release of python-mobile, by default the newest one.
 *
 * Usage: node update-python-mobile.js [version]
 * Prints the version if the file has changed, otherwise nothing.
 */
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const main = require('./lib/main');

const REPOSITORY = 'https://github.com/unofficialmohit/python-mobile';
const MAVEN =
  'https://repo1.maven.org/maven2/io/github/unofficialmohit/python-mobile';
const FILE = path.join(__dirname, '..', 'python-mobile.json');

/** Returns the commit of each release, by version. */
function releases() {
  const env = { ...process.env, GIT_TERMINAL_PROMPT: '0' };
  const list = execFileSync(
    'git',
    ['ls-remote', '--tags', `${REPOSITORY}.git`],
    {
      encoding: 'utf8',
      env,
    }
  );
  return parseTags(list);
}

function parseTags(list) {
  const commits = new Map();
  for (const [, commit, version, peeled] of list.matchAll(
    /^(\w+)\trefs\/tags\/(\d+\.\d+\.\d+)(\^\{\})?$/gm
  )) {
    // A tag with a message is an object of its own, and the line with ^{} names its commit.
    if (peeled || !commits.has(version)) commits.set(version, commit);
  }
  return commits;
}

function newest(versions) {
  const numbers = (version) => version.split('.').map(Number);
  return [...versions]
    .sort((a, b) => {
      const [left, right] = [numbers(a), numbers(b)];
      const place = left.findIndex((number, index) => number !== right[index]);
      return place === -1 ? 0 : left[place] - right[place];
    })
    .at(-1);
}

/** Reads the tables and texts of versions.toml. It has nothing else that matters here. */
function parseVersions(text) {
  const tables = {};
  let table = {};
  for (const line of text.split('\n')) {
    const header = line.match(/^\[([^[\]]+)\]$/);
    const entry = line.match(/^"?([\w.-]+)"? = "([^"]*)"$/);
    if (header) table = tables[header[1]] = {};
    else if (line.startsWith('[[')) table = {};
    else if (entry) table[entry[1]] = entry[2];
  }
  return tables;
}

/** Returns what the Android library needs, from its description on Maven Central. */
function parsePom(pom) {
  return [...pom.matchAll(/<dependency>(.*?)<\/dependency>/gs)].map(
    ([, text]) =>
      ['groupId', 'artifactId', 'version']
        .map((name) => text.match(new RegExp(`<${name}>(.*?)</${name}>`))[1])
        .join(':')
  );
}

function describe(version, commit, tables, pom) {
  const required = (value, name) => {
    if (!value) throw new Error(`python-mobile ${version} has no ${name}.`);
    return value;
  };
  const checksum = (name) => [
    name,
    required(tables.artifacts?.[name], `checksum for ${name}`),
  ];
  const python = required(tables.cpython?.version, 'version of Python');
  const uvFiles = Object.entries(tables)
    .filter(([name]) => name.startsWith('uv.files.'))
    .map(([name, { url, sha256 }]) => [
      name.slice('uv.files.'.length),
      { url, sha256 },
    ]);
  return {
    version,
    commit,
    repository: REPOSITORY,
    python,
    pythonSeries: python.split('.').slice(0, 2).join('.'),
    android: { dependencies: parsePom(pom) },
    ios: Object.fromEntries(
      ['Python.xcframework.zip', 'python-mobile-cocoapods.zip'].map(checksum)
    ),
    uv: {
      version: required(tables.uv?.version, 'version of uv'),
      files: Object.fromEntries(uvFiles),
    },
  };
}

async function load(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response.text();
}

async function update([wanted]) {
  const commits = releases();
  const version = wanted ?? newest(commits.keys());
  const commit = commits.get(version);
  if (!commit) throw new Error(`python-mobile has no version ${version}.`);
  // Maven Central gets a release a little later than GitHub.
  const pom = await load(`${MAVEN}/${version}/python-mobile-${version}.pom`);
  const raw = REPOSITORY.replace('github.com', 'raw.githubusercontent.com');
  const tables = parseVersions(await load(`${raw}/${commit}/versions.toml`));
  const text = `${JSON.stringify(describe(version, commit, tables, pom), null, 2)}\n`;
  if (fs.existsSync(FILE) && fs.readFileSync(FILE, 'utf8') === text) return;
  fs.writeFileSync(FILE, text);
  console.log(version);
}

if (require.main === module) main(update);

module.exports = { describe, newest, parseTags, parseVersions };
