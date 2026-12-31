import NativePythonMobile from './NativePythonMobile';
import { decode, encodeAt } from './codec';
import { PythonError, PythonException } from './errors';
import type { PythonErrorCode } from './errors';
import type {
  PythonArgument,
  PythonConfiguration,
  PythonKeywords,
  PythonValue,
} from './types';

/** Keyword arguments for a function of `Python.module`. Create them with `keywords`. */
export class Keywords<Values extends object = PythonKeywords> {
  constructor(readonly values: Values) {}
}

/** Passes arguments by name to a function of `Python.module`. They come after all other arguments. */
export function keywords<const Values extends PythonKeywords>(
  values: Values
): Keywords<Values> {
  return new Keywords(values);
}

/** The functions of a Python module, as `Python.module` returns them: each gives a promise. */
export type PythonModule<Functions> = {
  readonly [Name in keyof Functions]: Functions[Name] extends (
    ...args: infer Arguments
  ) => infer Result
    ? (...args: Arguments) => Promise<Awaited<Result>>
    : never;
};

/** What `Python.module` offers without a type argument. */
export type AnyPythonFunctions = {
  [name: string]: (
    ...args: (PythonArgument | Keywords<PythonKeywords>)[]
  ) => PythonValue;
};

type Request =
  | {
      action: 'call';
      module: string;
      function: string;
      arguments: unknown;
      keywords: unknown;
    }
  | { action: 'run'; source: string }
  | { action: 'add_module_paths'; paths: readonly string[] };

type Answer =
  | { value: Parameters<typeof decode>[0] }
  | { exception: { type: string; description: string; traceback: string } }
  | { unsupported: string };

let started: Promise<void> | undefined;

/**
 * Starts the interpreter. Calling it again does nothing: the first configuration stays in use.
 *
 * `call` and `run` start Python by themselves, so this is only needed for a configuration, or to have
 * the start behind you before the first call.
 *
 * Python can't be restarted while the app runs, so a failed start fails the same way every time.
 */
function start(configuration: PythonConfiguration = {}): Promise<void> {
  started ??= launch(configuration);
  return started;
}

async function launch({
  environment = {},
  modulePaths = [],
}: PythonConfiguration): Promise<void> {
  await native('ERR_PYTHON_START', () =>
    NativePythonMobile.start({ ...environment })
  );
  if (modulePaths.length > 0) {
    await send({ action: 'add_module_paths', paths: modulePaths });
  }
}

/**
 * Imports a module, calls one of its functions and returns the result.
 *
 * A coroutine, which an `async def` function returns, runs until it ends. All calls run one after
 * another on one background thread. One that never returns, such as a server, blocks those after it:
 * start it in a `threading.Thread` from Python.
 *
 * @typeParam Result - The type of the result. Nothing checks it while the app runs.
 * @throws PythonException when the Python code raises
 */
async function call<Result = PythonValue>(
  moduleName: string,
  name: string,
  args: readonly PythonArgument[] = [],
  named: PythonKeywords = {}
): Promise<Result> {
  // Converted before the first `await`, so that later changes to the objects have no effect.
  const request: Request = {
    action: 'call',
    module: moduleName,
    function: name,
    arguments: args.map((value, index) =>
      encodeAt(
        value,
        `Argument ${index + 1} of ${moduleName}.${name}`,
        new Set()
      )
    ),
    keywords: Object.fromEntries(
      Object.entries(named).map(([key, value]) => [
        key,
        encodeAt(value, `Argument ${key} of ${moduleName}.${name}`, new Set()),
      ])
    ),
  };
  await start();
  return (await send(request)) as Result;
}

/** Runs statements in Python's `__main__` module. Names defined there stay available for later calls. */
async function run(source: string): Promise<void> {
  await start();
  await send({ action: 'run', source });
}

/**
 * Returns an object with the functions of a Python module, for calls that TypeScript checks.
 *
 * ```ts
 * type Greetings = {
 *   greet(name: string, options?: Keywords<{ excited: boolean }>): { text: string };
 * };
 * const greetings = Python.module<Greetings>('greetings');
 * const { text } = await greetings.greet('Ada', keywords({ excited: true }));
 * ```
 */
function module<Functions = AnyPythonFunctions>(
  name: string
): PythonModule<Functions> {
  return new Proxy(Object.create(null), {
    get(_, property) {
      // `await` looks for a function `then` in everything that it gets.
      if (typeof property === 'symbol' || property === 'then') return undefined;
      return (...args: unknown[]) => {
        const last = args.at(-1);
        const named = last instanceof Keywords ? last.values : undefined;
        const positional = named === undefined ? args : args.slice(0, -1);
        return call(
          name,
          property,
          positional as PythonArgument[],
          named as PythonKeywords | undefined
        );
      };
    },
  });
}

async function send(request: Request): Promise<PythonValue> {
  const answer: Answer = JSON.parse(
    await native('ERR_PYTHON_BRIDGE', () =>
      NativePythonMobile.send(JSON.stringify(request))
    )
  );
  if ('exception' in answer) {
    const { type, description, traceback } = answer.exception;
    throw new PythonException(type, description, traceback);
  }
  if ('unsupported' in answer) {
    throw new PythonError(
      'ERR_PYTHON_UNSUPPORTED_RESULT',
      `The Python result can't be converted: ${answer.unsupported}`
    );
  }
  return decode(answer.value);
}

async function native<Result>(
  code: PythonErrorCode,
  body: () => Promise<Result>
): Promise<Result> {
  try {
    return await body();
  } catch (error) {
    throw new PythonError(
      code,
      error instanceof Error ? error.message : String(error)
    );
  }
}

/** The Python interpreter inside this app. */
export const Python = { start, call, run, module } as const;
