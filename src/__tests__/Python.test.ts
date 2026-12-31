import type { Spec } from '../NativePythonMobile';

const mockNative: jest.Mocked<Pick<Spec, 'start' | 'send'>> = {
  start: jest.fn(),
  send: jest.fn(),
};
jest.mock('../NativePythonMobile', () => ({
  __esModule: true,
  get default() {
    return mockNative;
  },
}));

type Library = typeof import('../index');

/** Python starts once per process, so every test gets its own copy of the library. */
function load(): Library {
  let library: Library | undefined;
  jest.isolateModules(() => {
    library = require('../index');
  });
  return library as Library;
}

const answer = (value: unknown) =>
  mockNative.send.mockResolvedValue(JSON.stringify(value));
const requests = () =>
  mockNative.send.mock.calls.map(([text]) => JSON.parse(text));

beforeEach(() => {
  jest.resetAllMocks();
  mockNative.start.mockResolvedValue(undefined);
  answer({ value: null });
});

test('the first call starts Python, and later ones do not', async () => {
  const { Python } = load();
  await Promise.all([Python.call('a', 'b'), Python.run('pass')]);
  await Python.call('a', 'b');
  expect(mockNative.start).toHaveBeenCalledTimes(1);
  expect(mockNative.start).toHaveBeenCalledWith({});
});

test('start passes its configuration, once', async () => {
  const { Python } = load();
  await Python.start({ environment: { A: '1' }, modulePaths: ['/x'] });
  await Python.start({ environment: { A: '2' } });
  expect(mockNative.start.mock.calls).toEqual([[{ A: '1' }]]);
  expect(requests()).toEqual([{ action: 'add_module_paths', paths: ['/x'] }]);
});

test('call passes arguments by position and by name', async () => {
  const { Python } = load();
  answer({ value: { $python: 'bytes', value: 'AP8=' } });
  const result = await Python.call('m', 'f', [1, undefined], { b: 'c' });
  expect(result).toEqual(new Uint8Array([0, 255]));
  expect(requests()).toEqual([
    {
      action: 'call',
      module: 'm',
      function: 'f',
      arguments: [1, null],
      keywords: { b: 'c' },
    },
  ]);
});

test('a typed module takes its last argument as keywords only if it is marked', async () => {
  const { keywords, Python } = load();
  const module = Python.module('m');
  await module.f?.('a', keywords({ b: 1 }));
  await module.f?.({ b: 1 });
  expect(
    requests().map((request) => [request.arguments, request.keywords])
  ).toEqual([
    [['a'], { b: 1 }],
    [[{ b: 1 }], {}],
  ]);
});

test('await leaves a module as it is', async () => {
  const { Python } = load();
  const module = Python.module('m');
  expect(await module).toBe(module);
  expect(mockNative.send).not.toHaveBeenCalled();
});

test('later changes to an argument have no effect', async () => {
  const { Python } = load();
  const list = [1];
  const promise = Python.call('m', 'f', [list]);
  list.push(2);
  await promise;
  expect(requests()[0].arguments).toEqual([[1]]);
});

test('an exception keeps its type, message and traceback', async () => {
  const { Python, PythonError, PythonException } = load();
  answer({
    exception: { type: 'ValueError', description: 'no', traceback: 'T' },
  });
  const error = await Python.call('m', 'f').catch((reason) => reason);
  expect(error).toBeInstanceOf(PythonException);
  expect(error).toBeInstanceOf(PythonError);
  expect(error).toMatchObject({
    message: 'ValueError: no',
    code: 'ERR_PYTHON_EXCEPTION',
    type: 'ValueError',
    description: 'no',
    traceback: 'T',
  });
});

test('an exception without a message shows its type', async () => {
  const { Python } = load();
  answer({ exception: { type: 'KeyError', description: '', traceback: '' } });
  await expect(Python.run('x')).rejects.toThrow(/^KeyError$/);
});

test('a result without a counterpart is an error of its own', async () => {
  const { Python } = load();
  answer({ unsupported: 'object has no JavaScript type' });
  await expect(Python.call('m', 'f')).rejects.toMatchObject({
    code: 'ERR_PYTHON_UNSUPPORTED_RESULT',
  });
});

test('a failed start fails every call in the same way', async () => {
  const { Python } = load();
  mockNative.start.mockRejectedValue(new Error('no library'));
  const expected = { code: 'ERR_PYTHON_START', message: 'no library' };
  await expect(Python.call('m', 'f')).rejects.toMatchObject(expected);
  await expect(Python.run('x')).rejects.toMatchObject(expected);
  expect(mockNative.start).toHaveBeenCalledTimes(1);
});

test('a wrong argument is named, and nothing reaches Python', async () => {
  const { Python } = load();
  const wrong = [1, { a: () => 1 }] as never;
  await expect(Python.call('m', 'f', wrong)).rejects.toThrow(
    'Argument 2 of m.f.a is a function'
  );
  expect(mockNative.start).not.toHaveBeenCalled();
});
