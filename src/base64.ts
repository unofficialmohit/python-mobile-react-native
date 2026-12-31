const ALPHABET =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const VALUES = new Map([...ALPHABET].map((letter, index) => [letter, index]));

// JavaScript limits the number of arguments of a function.
const CHUNK = 0x3000;

/* eslint-disable no-bitwise */

export function encodeBase64(bytes: Uint8Array): string {
  const parts: string[] = [];
  for (let start = 0; start < bytes.length; start += CHUNK) {
    let part = '';
    const end = Math.min(start + CHUNK, bytes.length);
    for (let index = start; index < end; index += 3) {
      const [first = 0, second, third] = bytes.subarray(index, index + 3);
      const group = (first << 16) | ((second ?? 0) << 8) | (third ?? 0);
      part += ALPHABET.charAt(group >> 18);
      part += ALPHABET.charAt((group >> 12) & 63);
      part += second === undefined ? '=' : ALPHABET.charAt((group >> 6) & 63);
      part += third === undefined ? '=' : ALPHABET.charAt(group & 63);
    }
    parts.push(part);
  }
  return parts.join('');
}

export function decodeBase64(text: string): Uint8Array {
  const length = text.endsWith('==')
    ? text.length - 2
    : text.length - (text.endsWith('=') ? 1 : 0);
  const bytes = new Uint8Array(Math.floor((length * 3) / 4));
  let position = 0;
  let buffer = 0;
  let bits = 0;
  for (let index = 0; index < length; index += 1) {
    buffer = ((buffer << 6) | (VALUES.get(text.charAt(index)) ?? 0)) & 0xffffff;
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[position] = (buffer >> bits) & 0xff;
      position += 1;
    }
  }
  return bytes;
}
