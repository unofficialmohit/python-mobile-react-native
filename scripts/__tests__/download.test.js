'use strict';

const { createHash } = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const zlib = require('node:zlib');

const { download } = require('../lib/download');
const { readFromZip } = require('../lib/zip');

const CONTENT = Buffer.from(
  Array.from({ length: 200_000 }, (_, index) => index % 253)
);
const DIGEST = createHash('sha256').update(CONTENT).digest('hex');

let folder;
let server;
let requests;
let respond;

beforeEach(async () => {
  jest.spyOn(console, 'log').mockImplementation(() => {});
  folder = fs.mkdtempSync(path.join(os.tmpdir(), 'python-mobile-test-'));
  requests = [];
  server = http.createServer((request, response) => {
    requests.push(request.headers.range);
    respond(request, response);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
});

afterEach(async () => {
  jest.restoreAllMocks();
  fs.rmSync(folder, { recursive: true });
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

const get = (digest = DIGEST) =>
  download(
    `http://127.0.0.1:${server.address().port}/file.zip`,
    digest,
    folder,
    { wait: 1 }
  );

test('continues after a lost connection', async () => {
  respond = (request, response) => {
    const from = Number(request.headers.range?.match(/\d+/)[0] ?? 0);
    response.writeHead(from ? 206 : 200, {
      'Content-Length': CONTENT.length - from,
    });
    if (requests.length < 3) {
      response.write(CONTENT.subarray(from, from + 70_000), () => {
        setTimeout(() => response.destroy(), 20);
      });
    } else {
      response.end(CONTENT.subarray(from));
    }
  };
  expect(fs.readFileSync(await get()).equals(CONTENT)).toBe(true);
  expect(requests).toHaveLength(3);
  expect(requests[2]).toMatch(/^bytes=[1-9]\d*-$/);
});

test('goes on for as long as every attempt brings something', async () => {
  respond = (request, response) => {
    const from = Number(request.headers.range?.match(/\d+/)[0] ?? 0);
    response.writeHead(206, { 'Content-Length': CONTENT.length - from });
    response.write(CONTENT.subarray(from, from + 10_000), () => {
      setTimeout(() => response.destroy(), 5);
    });
  };
  expect(fs.readFileSync(await get()).equals(CONTENT)).toBe(true);
  expect(requests.length).toBeGreaterThan(8);
});

test('gives up if the connection always ends at the same place', async () => {
  respond = (_, response) => {
    response.writeHead(200, { 'Content-Length': CONTENT.length });
    response.write(CONTENT.subarray(0, 10_000), () => {
      setTimeout(() => response.destroy(), 5);
    });
  };
  await expect(get()).rejects.toThrow("Can't download");
  expect(requests).toHaveLength(9);
});

test('starts again if the server ignores the range', async () => {
  respond = (_, response) => {
    response.writeHead(200, { 'Content-Length': CONTENT.length });
    if (requests.length === 1) {
      response.write(CONTENT.subarray(0, 50_000), () => {
        setTimeout(() => response.destroy(), 20);
      });
    } else {
      response.end(CONTENT);
    }
  };
  expect(fs.readFileSync(await get()).equals(CONTENT)).toBe(true);
});

test('a file that is there already needs no connection', async () => {
  respond = (_, response) => response.end(CONTENT);
  expect(await get()).toBe(await get());
  expect(requests).toHaveLength(1);
});

test('refuses a file with another checksum, and leaves nothing behind', async () => {
  respond = (_, response) => response.end('something else');
  await expect(get()).rejects.toThrow("isn't the expected file");
  expect(fs.readdirSync(folder)).toEqual([]);
});

test('a missing file is not tried again', async () => {
  respond = (_, response) => response.writeHead(404).end();
  await expect(get()).rejects.toThrow('the server answered 404');
  expect(requests).toHaveLength(1);
});

/** A zip archive with the two kinds of entries that exist in practice. */
function zipWith(files) {
  const locals = [];
  const entries = [];
  let offset = 0;
  for (const [name, content, compress] of files) {
    const data = compress ? zlib.deflateRawSync(content) : content;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(name.length, 26);
    const entry = Buffer.alloc(46);
    entry.writeUInt32LE(0x02014b50, 0);
    entry.writeUInt16LE(compress ? 8 : 0, 10);
    entry.writeUInt32LE(data.length, 20);
    entry.writeUInt16LE(name.length, 28);
    entry.writeUInt32LE(offset, 42);
    locals.push(local, Buffer.from(name), data);
    entries.push(entry, Buffer.from(name));
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(entries);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

test('reads one file from a zip archive', () => {
  const archive = path.join(folder, 'a.zip');
  fs.writeFileSync(
    archive,
    zipWith([
      ['x/readme', Buffer.from('stored'), false],
      ['x/scripts/uv', CONTENT, true],
    ])
  );
  expect(
    readFromZip(archive, (name) => name.endsWith('/uv')).equals(CONTENT)
  ).toBe(true);
  expect(readFromZip(archive, (name) => name === 'x/readme').toString()).toBe(
    'stored'
  );
  expect(() => readFromZip(archive, () => false)).toThrow("doesn't contain");
});
