import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { decodeBase64, encodeBase64 } from '../base64';
import { decode, encode } from '../codec';
import type { PythonArgument, PythonValue } from '../types';

const FOLDER = path.join(__dirname, '..', '..', 'python');

/** Lets the real Python side answer a request. */
function askPython(request: object): PythonValue {
  const program =
    'import sys, python_mobile_react_native as bridge\n' +
    'sys.stdout.write(bridge.answer(sys.stdin.read()))';
  const { stdout, stderr } = spawnSync('python3', ['-c', program], {
    input: JSON.stringify(request),
    encoding: 'utf8',
    env: { ...process.env, PYTHONPATH: FOLDER, PYTHONDONTWRITEBYTECODE: '1' },
  });
  expect(stderr).toBe('');
  return decode(JSON.parse(stdout).value);
}

/** Sends a value to Python, which returns it. */
const throughPython = (value: PythonArgument) =>
  askPython({
    action: 'call',
    module: 'copy',
    function: 'deepcopy',
    arguments: [encode(value)],
    keywords: {},
  });

test('base64 agrees with Node.js for every length and byte', () => {
  for (const length of [0, 1, 2, 3, 4, 255, 0x3000, 0x3001, 0x9001]) {
    const bytes = Uint8Array.from({ length }, (_, index) => (index * 7) % 256);
    const text = Buffer.from(bytes).toString('base64');
    expect(encodeBase64(bytes)).toBe(text);
    expect(decodeBase64(text)).toEqual(bytes);
  }
});

test('values survive the way to Python and back', () => {
  const value = {
    'null': null,
    'booleans': [true, false],
    'numbers': [0, 1, -1, 1.5, Number.MAX_SAFE_INTEGER, 5e-324, 1.5e300],
    'special': [NaN, Infinity, -Infinity],
    'large': [2n ** 53n, -(2n ** 200n)],
    'text': 'a\u0000é🐍\ud83d',
    'bytes': new Uint8Array([0, 127, 128, 255]),
    'nested': [[], {}, [[{ a: [1] }]]],
    'tagged': { $python: 'int', value: '1' },
    'twice tagged': { $python: { $python: null } },
    '__proto__x': 1,
    '': 'empty key',
  };
  expect(throughPython(value)).toEqual(value);
});

test('a number is an int only if JavaScript holds it exactly', () => {
  const kinds = [1, 1.0, -0, 0.5, 2 ** 53 - 1, 2 ** 53, 1e21, 2n ** 60n];
  const request = {
    action: 'call',
    module: 'builtins',
    function: 'repr',
    arguments: [encode(kinds)],
    keywords: {},
  };
  expect(askPython(request)).toBe(
    '[1, 1, -0.0, 0.5, 9007199254740991, 9007199254740992.0, 1e+21, 1152921504606846976]'
  );
});

test('small bigints come back as numbers', () => {
  expect(throughPython(5n)).toBe(5);
});

test('a key __proto__ stays a key', () => {
  const value = JSON.parse('{"__proto__": {"polluted": true}}');
  const result = throughPython(value) as object;
  expect(Object.keys(result)).toEqual(['__proto__']);
  expect('polluted' in {}).toBe(false);
  expect('polluted' in result).toBe(false);
});

test('undefined is None, but a property with it is left out', () => {
  expect(encode([undefined])).toEqual([null]);
  expect(encode({ a: undefined, b: 1 })).toEqual({ b: 1 });
});

test('a view passes only its own part of a buffer', () => {
  const { buffer } = new Uint8Array([1, 2, 3, 4]);
  expect(decode(encode(new Uint8Array(buffer, 1, 2)))).toEqual(
    new Uint8Array([2, 3])
  );
  expect(decode(encode(buffer))).toEqual(new Uint8Array([1, 2, 3, 4]));
});

test('the same object twice is no circle', () => {
  const shared = { a: 1 };
  expect(encode([shared, shared])).toEqual([{ a: 1 }, { a: 1 }]);
});

test.each([
  ['a function', { a: [() => 1] }, /value\.a\[0\] is a function/],
  ['a symbol', Symbol('x'), /value is a symbol/],
  ['a date', { at: new Date(0) }, /value\.at is a Date/],
  ['a map', new Map(), /value is a Map/],
])('refuses %s', (_, value, message) => {
  expect(() => encode(value as never)).toThrow(message);
});

test('refuses a structure that contains itself', () => {
  const circle: Record<string, unknown> = {};
  circle.self = circle;
  expect(() => encode(circle as PythonArgument)).toThrow(
    /value\.self contains itself/
  );
});
