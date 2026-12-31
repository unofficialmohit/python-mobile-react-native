'use strict';

const fs = require('node:fs');
const zlib = require('node:zlib');

const END = 0x06054b50;
const ENTRY = 0x02014b50;

/** Returns the content of the first file in a zip archive whose name matches. */
function readFromZip(archive, matches) {
  const zip = fs.readFileSync(archive);
  let end = zip.length - 22;
  while (end >= 0 && zip.readUInt32LE(end) !== END) end -= 1;
  if (end < 0) throw new Error(`${archive} isn't a zip file.`);
  let position = zip.readUInt32LE(end + 16);
  for (let left = zip.readUInt16LE(end + 10); left > 0; left -= 1) {
    if (zip.readUInt32LE(position) !== ENTRY) break;
    const nameLength = zip.readUInt16LE(position + 28);
    const name = zip.toString(
      'utf8',
      position + 46,
      position + 46 + nameLength
    );
    if (matches(name)) return readEntry(zip, position);
    position +=
      46 +
      nameLength +
      zip.readUInt16LE(position + 30) +
      zip.readUInt16LE(position + 32);
  }
  throw new Error(`${archive} doesn't contain the expected file.`);
}

function readEntry(zip, position) {
  const method = zip.readUInt16LE(position + 10);
  const size = zip.readUInt32LE(position + 20);
  const header = zip.readUInt32LE(position + 42);
  const start =
    header + 30 + zip.readUInt16LE(header + 26) + zip.readUInt16LE(header + 28);
  const content = zip.subarray(start, start + size);
  if (method === 0) return content;
  if (method === 8) return zlib.inflateRawSync(content);
  throw new Error(`The zip file uses the unknown compression ${method}.`);
}

module.exports = { readFromZip };
