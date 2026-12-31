import {
  keywords,
  Python,
  PythonError,
  PythonException,
  type Keywords,
  type PythonValue,
} from 'python-mobile-react-native';

type Greeting = { text: string; length: number };

type Greetings = {
  greet(name: string, options?: Keywords<{ excited: boolean }>): Greeting;
  greet_later(name: string): Greeting;
};

type StandardLibrary = {
  version: string;
  platform: 'android' | 'ios';
  sqlite: number;
  ssl: string;
  ctypes: number;
  zone: string;
};

export type Check = {
  name: string;
  /** Returns a text to show, and throws if something is wrong. */
  run(): Promise<string>;
};

function text(value: unknown): string {
  return JSON.stringify(value, (_, item) => {
    if (typeof item === 'bigint') return `${item}n`;
    if (item instanceof Uint8Array) return `bytes ${[...item].join(' ')}`;
    if (typeof item === 'number' && !Number.isFinite(item)) return String(item);
    return item;
  });
}

function expect(actual: unknown, expected: unknown): string {
  if (text(actual) !== text(expected)) {
    throw new Error(`expected ${text(expected)}, but got ${text(actual)}`);
  }
  return text(actual);
}

async function failure(promise: Promise<unknown>): Promise<unknown> {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  throw new Error('This should have failed.');
}

export const checks: Check[] = [
  {
    name: 'Start with an environment variable',
    async run() {
      const start = Date.now();
      await Python.start({ environment: { GREETING: 'hello' } });
      const time = Date.now() - start;
      expect(await Python.call('checks', 'variable', ['GREETING']), 'hello');
      return `${time} ms`;
    },
  },
  {
    name: 'Standard library',
    async run() {
      const result = await Python.call<StandardLibrary>(
        'checks',
        'standard_library'
      );
      expect(
        [result.sqlite, result.ctypes, result.zone],
        [42, 8, 'Asia/Kolkata']
      );
      return `Python ${result.version} on ${result.platform}, ${result.ssl}`;
    },
  },
  {
    name: 'Call a function of the app',
    async run() {
      const result = await Python.call<Greeting>(
        'greetings',
        'greet',
        ['Ada'],
        {
          excited: true,
        }
      );
      return expect(result, { text: 'Hello Ada!', length: 3 });
    },
  },
  {
    name: 'Call through a typed module',
    async run() {
      const greetings = Python.module<Greetings>('greetings');
      const { text: excited } = await greetings.greet(
        'Ada',
        keywords({ excited: true })
      );
      const later = await greetings.greet_later('Grace');
      return expect([excited, later.text], ['Hello Ada!', 'Hello Grace']);
    },
  },
  {
    name: 'Values to Python',
    async run() {
      const result = await Python.call('greetings', 'describe', [
        {
          whole: 1,
          fraction: 1.5,
          large: 2n ** 70n,
          nan: NaN,
          nothing: null,
          yes: true,
          bytes: new Uint8Array([0, 255]),
          text: 'a\u0000é🐍',
          list: [[]],
          tagged: { $python: 1 },
        },
      ]);
      return expect(result, {
        whole: 'int 1',
        fraction: 'float 1.5',
        large: 'int 1180591620717411303424',
        nan: 'float nan',
        nothing: 'NoneType None',
        yes: 'bool True',
        bytes: "bytes b'\\x00\\xff'",
        text: "str 'a\\x00é🐍'",
        list: [[]],
        tagged: { $python: 'int 1' },
      });
    },
  },
  {
    name: 'Values from Python',
    async run() {
      return expect(await Python.call('greetings', 'python_values'), {
        none: null,
        tuple: [1, 2.5, 'three'],
        set: [7],
        bytes: new Uint8Array([0, 255]),
        large: 2n ** 64n,
        negative: -(2n ** 64n),
        infinite: -Infinity,
        nan: NaN,
        surrogate: '\ud83d',
        emoji: '🐍',
        tagged: { $python: 'int', value: 'no number' },
      });
    },
  },
  {
    name: 'One megabyte of bytes, both ways',
    async run() {
      const bytes = Uint8Array.from(
        { length: 1024 * 1024 },
        (_, index) => index % 251
      );
      const start = Date.now();
      const result = await Python.call<Uint8Array>('greetings', 'echo', [
        bytes,
      ]);
      const same =
        result.length === bytes.length &&
        result.every((byte, index) => byte === bytes[index]);
      expect(same, true);
      return `${Date.now() - start} ms`;
    },
  },
  {
    name: 'Run statements',
    async run() {
      await Python.run('import math\nanswer = math.factorial(5)');
      await Python.run('assert answer == 120\ndef get(): return answer');
      return expect(await Python.call('__main__', 'get'), 120);
    },
  },
  {
    name: 'Package of the app, with a data file',
    async run() {
      const area = await Python.call('shapes', 'area', [3]);
      const unit = await Python.call('shapes.square', 'unit');
      return expect([area, unit], [9, 'square metres']);
    },
  },
  {
    name: 'Packages from PyPI',
    async run() {
      const result = await Python.call<{
        orjson: Uint8Array;
        yaml: PythonValue;
      }>('checks', 'packages');
      expect(String.fromCharCode(...result.orjson), '{"a":[1,2]}');
      return expect(result.yaml, { a: [1, 2] });
    },
  },
  {
    name: 'HTTPS request',
    async run() {
      const result = await Python.call<{ status: number; characters: number }>(
        'checks',
        'download',
        ['https://www.python.org/']
      );
      expect(result.status, 200);
      return `${result.characters} characters`;
    },
  },
  {
    name: 'Exception',
    async run() {
      const error = await failure(
        Python.call('greetings', 'fail', ['no luck'])
      );
      if (!(error instanceof PythonException)) throw error;
      expect([error.type, error.description], ['ValueError', 'no luck']);
      expect(error.traceback.includes('greetings.py'), true);
      expect(error.traceback.includes('python_mobile_react_native'), false);
      return error.message;
    },
  },
  {
    name: 'Missing module, and sys.exit()',
    async run() {
      const missing = await failure(Python.call('no_such_module', 'f'));
      const exit = await failure(Python.call('greetings', 'leave'));
      return expect(
        [missing, exit].map((error) => (error as PythonException).type),
        ['ModuleNotFoundError', 'SystemExit']
      );
    },
  },
  {
    name: 'Result without a counterpart',
    async run() {
      const error = await failure(Python.call('greetings', 'give_object'));
      if (!(error instanceof PythonError)) throw error;
      expect(error.code, 'ERR_PYTHON_UNSUPPORTED_RESULT');
      return error.message;
    },
  },
  {
    name: 'JavaScript goes on while Python works',
    async run() {
      let ticks = 0;
      const timer = setInterval(() => (ticks += 1), 20);
      const result = await Python.call('greetings', 'slow', [0.5]);
      clearInterval(timer);
      expect([result, ticks > 5], ['done', true]);
      return `${ticks} ticks in 500 ms`;
    },
  },
];
