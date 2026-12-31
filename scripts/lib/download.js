'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { pipeline } = require('node:stream/promises');
const { setTimeout: sleep } = require('node:timers/promises');

/** So many attempts in a row may bring nothing new. A bad connection can need many that do. */
const ATTEMPTS = 8;
/** A connection that delivers nothing for this long is given up. */
const SILENCE = 30_000;

async function sha256(file) {
  const hash = createHash('sha256');
  await pipeline(fs.createReadStream(file), hash);
  return hash.digest('hex');
}

/**
 * Downloads a file into a folder unless it is there already, and returns its path.
 *
 * A lost connection continues where it ended. Only a file with the expected checksum gets its name.
 */
async function download(url, digest, folder, { wait = 1000 } = {}) {
  const target = path.join(
    folder,
    `${digest.slice(0, 16)}-${path.basename(url)}`
  );
  if (fs.existsSync(target)) return target;
  fs.mkdirSync(folder, { recursive: true });
  // Two builds at the same time must not write to the same file.
  const partial = `${target}.${process.pid}.partial`;
  console.log(`Downloading ${url}`);
  try {
    let most = 0;
    for (let attempt = 1; ; attempt += 1) {
      try {
        await continueDownload(url, partial);
        break;
      } catch (error) {
        const size = sizeOf(partial);
        if (size > most) {
          most = size;
          attempt = 0;
        }
        if (attempt === ATTEMPTS || error.permanent) {
          throw new Error(
            `Can't download ${url}: ${error.cause?.message ?? error.message}`
          );
        }
        await sleep(wait * attempt);
      }
    }
    const actual = await sha256(partial);
    if (actual !== digest) {
      throw new Error(
        `${url} isn't the expected file: its SHA-256 is ${actual}, not ${digest}.`
      );
    }
    fs.renameSync(partial, target);
  } finally {
    fs.rmSync(partial, { force: true });
  }
  return target;
}

function sizeOf(file) {
  return fs.statSync(file, { throwIfNoEntry: false })?.size ?? 0;
}

async function continueDownload(url, file) {
  const have = sizeOf(file);
  const control = new AbortController();
  let timer;
  const watch = () => {
    clearTimeout(timer);
    timer = setTimeout(
      () => control.abort(new Error('the server went silent')),
      SILENCE
    );
  };
  watch();
  try {
    const response = await fetch(url, {
      headers: have > 0 ? { Range: `bytes=${have}-` } : {},
      signal: control.signal,
    });
    // The file was complete already.
    if (have > 0 && response.status === 416) return;
    if (!response.ok) {
      const error = new Error(`the server answered ${response.status}`);
      error.permanent =
        response.status >= 400 &&
        response.status < 500 &&
        response.status !== 429;
      throw error;
    }
    const progress = async function* (chunks) {
      for await (const chunk of chunks) {
        watch();
        yield chunk;
      }
    };
    // A server that ignores the range sends everything again.
    const flags = response.status === 206 ? 'a' : 'w';
    await pipeline(
      response.body,
      progress,
      fs.createWriteStream(file, { flags })
    );
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { download, sha256 };
