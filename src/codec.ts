/**
 * Converts values to JSON and back. python/python_mobile_react_native.py does the same on the side of
 * Python, so change both.
 *
 * What JSON lacks is written as an object with the property `$python`:
 *
 * - `{"$python": "bytes", "value": "<base64>"}`
 * - `{"$python": "int", "value": "<digits>"}` for a `bigint`
 * - `{"$python": "float", "value": "nan"}`, or another text that Python's `float` understands
 * - `{"$python": "dict", "value": {...}}` for a dictionary that has such a key itself
 */
import { decodeBase64, encodeBase64 } from './base64';
import type { PythonArgument, PythonValue } from './types';

const TAG = '$python';

type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const tagged = (tag: string, value: Json): Json => ({ [TAG]: tag, value });

/** @throws TypeError for anything that Python can't receive */
export function encode(value: PythonArgument): Json {
  return encodeAt(value, 'value', new Set());
}

export function encodeAt(
  value: unknown,
  path: string,
  parents: Set<object>
): Json {
  switch (typeof value) {
    case 'undefined':
      return null;
    case 'boolean':
    case 'string':
      return value;
    case 'number':
      return encodeNumber(value);
    case 'bigint':
      return tagged('int', value.toString());
    case 'object':
      return value === null ? null : encodeObject(value, path, parents);
    default:
      throw new TypeError(
        `${path} is a ${typeof value}, which Python can't receive.`
      );
  }
}

function encodeNumber(value: number): Json {
  if (Number.isNaN(value)) return tagged('float', 'nan');
  if (!Number.isFinite(value))
    return tagged('float', value > 0 ? 'inf' : '-inf');
  // JSON would turn these into an `int`: it has no negative zero, and JavaScript writes 2 ** 60 with all digits.
  if (
    Object.is(value, -0) ||
    (Number.isInteger(value) && !Number.isSafeInteger(value))
  ) {
    return tagged('float', Object.is(value, -0) ? '-0.0' : String(value));
  }
  return value;
}

function encodeObject(value: object, path: string, parents: Set<object>): Json {
  if (value instanceof ArrayBuffer) {
    return tagged('bytes', encodeBase64(new Uint8Array(value)));
  }
  if (ArrayBuffer.isView(value)) {
    const { buffer, byteOffset, byteLength } = value;
    const bytes = new Uint8Array(buffer, byteOffset, byteLength);
    return tagged('bytes', encodeBase64(bytes));
  }
  if (parents.has(value)) {
    throw new TypeError(`${path} contains itself, which Python can't receive.`);
  }
  parents.add(value);
  const result = Array.isArray(value)
    ? value.map((item, index) => encodeAt(item, `${path}[${index}]`, parents))
    : encodeDictionary(value, path, parents);
  parents.delete(value);
  return result;
}

function encodeDictionary(
  value: object,
  path: string,
  parents: Set<object>
): Json {
  const prototype = Object.getPrototypeOf(value);
  if (prototype !== null && Object.getPrototypeOf(prototype) !== null) {
    const name = value.constructor?.name || 'object of a class';
    throw new TypeError(
      `${path} is a ${name}, which Python can't receive. Convert it to a plain object, a text or a number.`
    );
  }
  const entries = Object.entries(value).filter(
    ([, item]) => item !== undefined
  );
  const result = Object.fromEntries(
    entries.map(([key, item]) => [
      key,
      encodeAt(item, `${path}.${key}`, parents),
    ])
  );
  return TAG in result ? tagged('dict', result) : result;
}

export function decode(value: Json): PythonValue {
  if (value === null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(decode);
  const tag = value[TAG];
  if (tag === undefined) return decodeDictionary(value);
  const content = value.value;
  switch (tag) {
    case 'bytes':
      return decodeBase64(content as string);
    case 'int':
      return BigInt(content as string);
    case 'float':
      return { 'nan': NaN, 'inf': Infinity, '-inf': -Infinity }[
        content as 'nan' | 'inf' | '-inf'
      ];
    default:
      return decodeDictionary(content as { [key: string]: Json });
  }
}

function decodeDictionary(value: { [key: string]: Json }): PythonValue {
  // Not an assignment to a new object, which would treat the key `__proto__` in its own way.
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, decode(item)])
  );
}
