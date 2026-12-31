"""Answers the requests of the JavaScript side.

Requests and answers are JSON. src/codec.ts converts values in the same way, so change both.
"""

import asyncio
import base64
import importlib
import inspect
import json
import math
import sys
import traceback

TAG = "$python"

# JavaScript's `number` holds whole numbers exactly only up to this one
MAXIMUM_SAFE_INTEGER = 2**53 - 1

# deeper nesting is taken for a structure that contains itself
MAXIMUM_DEPTH = 200


class UnsupportedResult(Exception):
    """The result holds something that has no JavaScript counterpart."""


def answer(request: str) -> str:
    """Do what a request asks for. This never raises, because exceptions are answers too."""
    try:
        message = json.loads(request)
        action = ACTIONS[message.pop("action")]
    except Exception as error:  # an answer too
        return json.dumps({"exception": _describe(error, error.__traceback__)})
    try:
        value = action(**message)
    except BaseException as error:  # also SystemExit, which must not end the app
        return json.dumps({"exception": _describe(error, _own_part(error))})
    try:
        return json.dumps({"value": encode(value)}, allow_nan=False)
    except UnsupportedResult as error:
        return json.dumps({"unsupported": str(error)})


def _call(module: str, function: str, arguments: list, keywords: dict) -> object:
    target = getattr(importlib.import_module(module), function)
    result = target(
        *map(decode, arguments), **{key: decode(value) for key, value in keywords.items()}
    )
    return asyncio.run(result) if inspect.iscoroutine(result) else result


def _run(source: str) -> None:
    exec(compile(source, "<string>", "exec"), importlib.import_module("__main__").__dict__)


def _add_module_paths(paths: list[str]) -> None:
    sys.path[:0] = [path for path in paths if path not in sys.path]
    importlib.invalidate_caches()


ACTIONS = {"call": _call, "run": _run, "add_module_paths": _add_module_paths}


def decode(value: object) -> object:
    """Turn a value from JSON into the one that JavaScript passed."""
    if isinstance(value, list):
        return [decode(item) for item in value]
    if not isinstance(value, dict):
        return value
    tag = value.get(TAG)
    if tag is None:
        return {key: decode(item) for key, item in value.items()}
    content = value["value"]
    if tag == "bytes":
        return base64.b64decode(content)
    if tag == "int":
        return int(content)
    if tag == "float":
        return float(content)
    return {key: decode(item) for key, item in content.items()}


def encode(value: object, depth: int = 0) -> object:
    """Turn a value into one that JSON can hold."""
    if value is None or isinstance(value, (bool, str)):
        return value
    if isinstance(value, int):
        number = int(value)
        return number if abs(number) <= MAXIMUM_SAFE_INTEGER else _tagged("int", _digits(number))
    if isinstance(value, float):
        number = float(value)
        return number if math.isfinite(number) else _tagged("float", str(number))
    if isinstance(value, (bytes, bytearray)):
        return _tagged("bytes", base64.b64encode(value).decode("ascii"))
    if depth >= MAXIMUM_DEPTH:
        raise UnsupportedResult(f"it is nested more than {MAXIMUM_DEPTH} levels deep")
    if isinstance(value, (list, tuple, set, frozenset)):
        return [encode(item, depth + 1) for item in value]
    if isinstance(value, dict):
        return _encode_dict(value, depth)
    raise UnsupportedResult(f"{type(value).__name__} has no JavaScript type")


def _encode_dict(value: dict, depth: int) -> object:
    for key in value:
        if not isinstance(key, str):
            raise UnsupportedResult(f"a dictionary key is {type(key).__name__}, not str")
    result = {key: encode(item, depth + 1) for key, item in value.items()}
    return _tagged("dict", result) if TAG in result else result


def _tagged(tag: str, value: object) -> dict:
    return {TAG: tag, "value": value}


def _digits(number: int) -> str:
    try:
        return str(number)
    except ValueError as error:  # Python refuses to write numbers with thousands of digits
        raise UnsupportedResult("an int has too many digits") from error


def _describe(error: BaseException, start: object) -> dict:
    kind = type(error)
    name = (
        kind.__qualname__
        if kind.__module__ == "builtins"
        else f"{kind.__module__}.{kind.__qualname__}"
    )
    try:
        description = str(error)
    except Exception as nested:  # a broken __str__ must not hide the original error
        description = f"<no message: {type(nested).__name__} in __str__>"
    text = "".join(traceback.format_exception(kind, error, start))
    return {"type": name, "description": description, "traceback": text}


def _own_part(error: BaseException) -> object:
    """Return the traceback without the lines of this file, which say nothing about the app's code."""
    step = error.__traceback__
    while step is not None and step.tb_frame.f_code.co_filename == __file__:
        step = step.tb_next
    return step
