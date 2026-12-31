/** Why a call into Python failed. */
export type PythonErrorCode =
  /** The interpreter could not start. */
  | 'ERR_PYTHON_START'
  /** Python code raised an exception. The error is a `PythonException`. */
  | 'ERR_PYTHON_EXCEPTION'
  /** The result holds something that has no JavaScript counterpart. */
  | 'ERR_PYTHON_UNSUPPORTED_RESULT'
  /** The connection between JavaScript and Python failed. */
  | 'ERR_PYTHON_BRIDGE';

/** The base class of all errors from this library. */
export class PythonError extends Error {
  readonly code: PythonErrorCode;

  constructor(code: PythonErrorCode, message: string) {
    super(message);
    this.name = 'PythonError';
    this.code = code;
  }
}

/** Python code raised an exception. */
export class PythonException extends PythonError {
  /** The name of the exception's class, such as `ValueError` or `json.decoder.JSONDecodeError`. */
  readonly type: string;
  /** What `str(exception)` returns. */
  readonly description: string;
  /** The text that Python itself would print. */
  readonly traceback: string;

  constructor(type: string, description: string, traceback: string) {
    super(
      'ERR_PYTHON_EXCEPTION',
      description === '' ? type : `${type}: ${description}`
    );
    this.name = 'PythonException';
    this.type = type;
    this.description = description;
    this.traceback = traceback;
  }
}
