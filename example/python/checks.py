"""Uses the parts of Python that are most likely to break in an app."""

import ctypes
import os
import sqlite3
import ssl
import sys
import zoneinfo


def standard_library():
    database = sqlite3.connect(":memory:")
    (total,) = database.execute(
        "select sum(value) from (select 40 as value union select 2)"
    ).fetchone()
    return {
        "version": ".".join(map(str, sys.version_info[:3])),
        "platform": sys.platform,
        "sqlite": total,
        "ssl": ssl.OPENSSL_VERSION,
        "ctypes": ctypes.sizeof(ctypes.c_void_p),
        "zone": str(zoneinfo.ZoneInfo("Asia/Kolkata")),
    }


def packages():
    import orjson
    import yaml

    return {
        "orjson": orjson.dumps({"a": [1, 2]}),
        "yaml": yaml.load("a: [1, 2]", Loader=yaml.CSafeLoader),
    }


def download(url):
    import requests

    response = requests.get(url, timeout=20)
    return {"status": response.status_code, "characters": len(response.text)}


def variable(name):
    return os.environ.get(name)
