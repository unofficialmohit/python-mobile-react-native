'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { update } = require('../update-python-mobile');

const RELEASES = 'https://example.com/python-mobile/releases';
const settings = {
  release: {
    version: '0.9.0',
    repository: 'https://example.com/python-mobile',
  },
};

let folder;
let file;

beforeEach(() => {
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'update-'));
  file = path.join(folder, 'python-mobile.json');
  jest.spyOn(console, 'log').mockImplementation(() => {});
});

afterEach(() => {
  fs.rmSync(folder, { recursive: true });
  jest.restoreAllMocks();
});

/** A GitHub whose newest release is `latest`, and that has these files. */
function github(latest, files = {}) {
  jest.spyOn(global, 'fetch').mockImplementation(async (url) => {
    if (url === `${RELEASES}/latest`)
      return { ok: true, url: `${RELEASES}/${latest}` };
    const text = files[url];
    return text === undefined
      ? { ok: false, status: 404 }
      : { ok: true, url, text: async () => text };
  });
}

const described = (version) => `${JSON.stringify({ version }, null, 2)}\n`;

test('moves to the newest release', async () => {
  const text = described('0.10.0');
  github('tag/0.10.0', { [`${RELEASES}/download/0.10.0/release.json`]: text });
  await update([], settings, file);
  expect(fs.readFileSync(file, 'utf8')).toBe(text);
  expect(console.log).toHaveBeenCalledWith('0.10.0');
});

test('moves to the release that somebody asks for', async () => {
  const text = described('0.9.1');
  github('tag/0.10.0', { [`${RELEASES}/download/0.9.1/release.json`]: text });
  await update(['0.9.1'], settings, file);
  expect(fs.readFileSync(file, 'utf8')).toBe(text);
});

test('does nothing if the newest release is in use already', async () => {
  github('tag/0.9.0');
  await update([], settings, file);
  expect(fs.existsSync(file)).toBe(false);
  expect(console.log).not.toHaveBeenCalled();
});

test('leaves the file alone if something is wrong', async () => {
  const address = `${RELEASES}/download/0.10.0/release.json`;
  github('tag/0.10.0');
  await expect(update([], settings, file)).rejects.toThrow(
    `${address} answered 404.`
  );
  github('tag/0.10.0', { [address]: described('0.11.0') });
  await expect(update([], settings, file)).rejects.toThrow(
    'describes another version'
  );
  // GitHub shows the list if there is no release.
  github('');
  await expect(update([], settings, file)).rejects.toThrow(
    "isn't the page of a release"
  );
  expect(fs.existsSync(file)).toBe(false);
});
