import asyncio
import time


def greet(name, excited=False):
    return {"text": f"Hello {name}" + ("!" if excited else ""), "length": len(name)}


async def greet_later(name):
    await asyncio.sleep(0.05)
    return greet(name)


def echo(value):
    return value


def describe(value):
    """Say what arrived, to test how values are converted."""
    if isinstance(value, dict):
        return {key: describe(item) for key, item in value.items()}
    if isinstance(value, list):
        return [describe(item) for item in value]
    return f"{type(value).__name__} {value!r}"


def python_values():
    return {
        "none": None,
        "tuple": (1, 2.5, "three"),
        "set": {7},
        "bytes": b"\x00\xff",
        "large": 2**64,
        "negative": -(2**64),
        "infinite": float("-inf"),
        "nan": float("nan"),
        "surrogate": "\ud83d",
        "emoji": "🐍",
        "tagged": {"$python": "int", "value": "no number"},
    }


def fail(message):
    raise ValueError(message)


def give_object():
    return {"inside": [object()]}


def leave():
    raise SystemExit("this must not end the app")


def slow(seconds):
    time.sleep(seconds)
    return "done"
