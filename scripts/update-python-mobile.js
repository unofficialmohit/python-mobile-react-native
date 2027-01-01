'use strict';

/**
 * Writes python-mobile.json for a release of python-mobile, by default the newest one. Each release after
 * 0.1.0 has the whole file as release.json.
 *
 * Usage: node update-python-mobile.js [version]
 * Prints the version if the file has changed, otherwise nothing.
 */
const fs = require('node:fs');
const path = require('node:path');

const main = require('./lib/main');
const settings = require('./lib/settings');

const FILE = path.join(settings.PACKAGE_DIR, 'python-mobile.json');

async function load(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`${url} answered ${response.status}.`);
  return response;
}

async function newest(releases) {
  // GitHub sends this to the page of the newest release, whose address ends with its version.
  const { url } = await load(`${releases}/latest`);
  const version = url.match(/\/tag\/(\d+\.\d+\.\d+)$/)?.[1];
  if (!version) throw new Error(`${url} isn't the page of a release.`);
  return version;
}

async function update([wanted], { release } = settings, file = FILE) {
  const releases = `${release.repository}/releases`;
  const version = wanted ?? (await newest(releases));
  if (version === release.version) return;
  const url = `${releases}/download/${version}/release.json`;
  const text = await (await load(url)).text();
  if (JSON.parse(text).version !== version) {
    throw new Error(`${url} describes another version.`);
  }
  fs.writeFileSync(file, text);
  console.log(version);
}

if (require.main === module) main(update);

module.exports = { update };
