/**
 * A value that Python returned.
 *
 * | Python | JavaScript |
 * | --- | --- |
 * | `None` | `null` |
 * | `bool` | `boolean` |
 * | `int` | `number`, or `bigint` outside of the range that `number` holds exactly |
 * | `float` | `number` |
 * | `str` | `string` |
 * | `bytes`, `bytearray` | `Uint8Array` |
 * | `list`, `tuple`, `set`, `frozenset` | array |
 * | `dict` with text keys | object |
 */
export type PythonValue =
  | null
  | boolean
  | number
  | bigint
  | string
  | Uint8Array
  | PythonValue[]
  | { [key: string]: PythonValue };

/**
 * A value that can be passed to Python.
 *
 * A `number` becomes an `int` if it is whole and `Number.isSafeInteger`, otherwise a `float`. A
 * `bigint` is always an `int`. `undefined` becomes `None`, but an object's property with that value is
 * left out.
 */
export type PythonArgument =
  | null
  | undefined
  | boolean
  | number
  | bigint
  | string
  | ArrayBuffer
  | ArrayBufferView
  | readonly PythonArgument[]
  | { readonly [key: string]: PythonArgument };

/** Arguments that Python receives by name. */
export type PythonKeywords = { readonly [name: string]: PythonArgument };

/** How `Python.start` sets up the interpreter. */
export interface PythonConfiguration {
  /** Values for Python's `os.environ`. */
  readonly environment?: Readonly<Record<string, string>>;
  /**
   * Folders with more Python modules, for example ones that the app has downloaded. Python searches
   * them before the modules that are part of the app.
   */
  readonly modulePaths?: readonly string[];
}
