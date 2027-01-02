# python-mobile-react-native

Real CPython 3.15 inside a React Native app, on Android and iOS, with packages from PyPI. Install it, put Python files
into a folder, and call them from TypeScript. There is nothing to change in `android/` or `ios/`.

It is the React Native library for [python-mobile](https://github.com/unofficialmohit/python-mobile).

**Documentation: [python-mobile.github.io/react-native](https://python-mobile.github.io/react-native/)**

```python
# python/greetings.py
def greet(name, excited=False):
    return {"text": f"Hello {name}" + ("!" if excited else ""), "length": len(name)}
```

```ts
import { Python } from 'python-mobile-react-native';

const { text } = await Python.call<{ text: string; length: number }>(
  'greetings',
  'greet',
  ['Ada'],
  { excited: true }
);
console.log(text); // Hello Ada!
```

## Install

```bash
npm install python-mobile-react-native
npx pod-install   # for iOS
```

If your app uses the [Swift Package Manager](#swift-package-manager) for iOS, run `npx react-native spm update` in
place of `npx pod-install`, here and below.

Then build the app as usual. The build downloads Python and everything else it needs, once per computer.

| | |
| --- | --- |
| React Native | 0.80 or later with the New Architecture. Tested with 0.89 |
| Android | 7 (API 24) or later, on 64-bit devices (`arm64-v8a`, `x86_64`) |
| iOS | the oldest version that your React Native supports, on devices and simulators, with CocoaPods, or with the Swift Package Manager from React Native 0.88 |

Python has no 32-bit version for Android. An app can still support such phones: there `Python.start` fails, and
everything else works.

Expo Go can't load native libraries. Use a development build.

### Swift Package Manager

React Native 0.88 and later can build an iOS app without CocoaPods. This library supports that, and has nothing to set
up. To move an app from CocoaPods to it:

```bash
npx react-native spm add --deintegrate
```

From then on, open the `.xcodeproj` in place of the `.xcworkspace`. Run `npx react-native spm update`:

- after every change of `requirements.txt`, `pylock.ios.toml` or the [settings](#settings)
- after an update of this library
- after you have cloned the app, because Git doesn't have the generated files

If you forget it after a change of the packages or of this library, the build stops and names the command. Changes of
your Python modules need only a new build. `npx react-native spm deinit` and then `npx pod-install` go back to
CocoaPods.

## Add Python code

Put your modules into a folder `python` next to `package.json`:

```
my-app/
├── package.json
└── python/
    ├── greetings.py
    ├── shop/
    │   ├── __init__.py
    │   └── prices.json
    └── requirements.txt
```

Other files, such as `prices.json`, become part of the app too. Build the app again after a change: reloading the
JavaScript doesn't bring new Python code.

Don't let the name of a folder start with `_`. Android leaves out such folders, so the build stops and names it.

## Add packages from PyPI

List them in `python/requirements.txt`. What they need themselves is added for you.

```
requests
pyyaml==6.0.5
```

- **Android:** build the app.
- **iOS:** run `npx pod-install` after every change of the file. This needs Xcode.

The first build writes the exact versions to `python/pylock.android.toml` and `python/pylock.ios.toml`. **Commit both
files**, so that everybody builds the same app. To get newer versions, delete them.

All packages work that are written only in Python, and many with compiled code, such as pydantic, lxml and
cryptography. [python-mobile](https://github.com/unofficialmohit/python-mobile#add-python-packages) has the details. A
package that doesn't work stops the build with a message that names it.

## Use

### `Python.call(module, function, args?, keywords?)`

Imports a module, calls its function and returns a promise of the result. The type argument says what you expect.
Nothing checks it while the app runs. Without it, the result is a `PythonValue`.

```ts
const total = await Python.call<number>('math', 'fsum', [[0.1, 0.2]]);
```

`async def` functions work too: the call runs them until they end.

### `Python.module(name)`

Describe a module once, and TypeScript checks every call:

```ts
import { keywords, Python, type Keywords } from 'python-mobile-react-native';

type Greetings = {
  greet(
    name: string,
    options?: Keywords<{ excited: boolean }>
  ): { text: string; length: number };
};

const greetings = Python.module<Greetings>('greetings');
const { text } = await greetings.greet('Ada', keywords({ excited: true }));
```

### `Python.run(source)`

Runs statements in Python's `__main__` module. Names defined there stay available for later calls.

```ts
await Python.run('import math; answer = math.factorial(5)');
```

### `Python.start(configuration?)`

The first call starts Python by itself. Start it yourself to do that earlier, or to configure it:

```ts
await Python.start({
  environment: { API_URL: 'https://example.com' }, // for os.environ
  modulePaths: [folder], // more folders with modules, such as downloaded ones
});
```

Python starts once while the app runs. Later configurations have no effect.

### Values

| TypeScript | Python |
| --- | --- |
| `null`, `undefined` | `None` |
| `boolean` | `bool` |
| `number` | `int` if it is whole and safe (`Number.isSafeInteger`), otherwise `float` |
| `bigint` | `int` |
| `string` | `str` |
| `Uint8Array`, `ArrayBuffer` | `bytes` |
| array | `list` |
| plain object | `dict` |

The way back is the same, with these additions: tuples and sets become arrays, and an `int` that a `number` can't hold
exactly becomes a `bigint`. For anything else, such as a `datetime` or a dataclass, convert it in Python first. The
types of arguments accept a `type`, but not an `interface`, because others can extend it with anything.

### Errors

```ts
import { PythonError, PythonException } from 'python-mobile-react-native';

try {
  await Python.call('shop', 'buy', ['book']);
} catch (error) {
  if (error instanceof PythonException) {
    console.log(error.type, error.description, error.traceback); // ValueError, ...
  } else if (error instanceof PythonError) {
    console.log(error.code); // such as ERR_PYTHON_START
  }
}
```

### Run a server

Start it in a thread, so that other calls don't wait for it. On an iPhone it also needs a check: if the phone is locked
while your app is in the background, iOS closes the server's port, and the server doesn't notice. So connect to the port
whenever the app comes back. If that fails, start a new server with the same address and handler:

```python
# python/server.py
import socket
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

from python_mobile.lifecycle import on_resume

server = None


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        self.send_response(200)
        self.end_headers()
        self.wfile.write(b"Hello from Python")


def start(port=8000):
    if server is None:
        serve(("127.0.0.1", port), Handler)


def serve(address, handler):
    global server
    server = ThreadingHTTPServer(address, handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()


@on_resume
def restart_if_closed():
    if server is None:
        return
    try:
        socket.create_connection(server.server_address, timeout=2).close()
    except OSError:
        server.shutdown()
        server.server_close()
        serve(server.server_address, server.RequestHandlerClass)
```

```ts
await Python.call('server', 'start');
```

`on_resume` and `on_pause` call any function without arguments when the app comes back or goes to the background, on iOS
and Android. The functions run one after another on a thread of their own, so they never block your interface, and don't
wait for a call that is still running. An error in one goes to the system log and doesn't stop the others.
You don't need React Native's `AppState` for this. [The website](https://python-mobile.github.io/guide/server) has more
about both.

**To test it,** install a release build and open it from the home screen. Lock the phone for a minute, unlock it and
open the app again. The server must answer. Don't start the app from Xcode for this: while its debugger is attached, iOS
keeps the app running.

### Good to know

- **Threads:** Python runs on its own thread, so it never blocks your interface. Calls run one after another. Start a
  [server](#run-a-server) or another endless task in a `threading.Thread`, otherwise later calls wait for it.
- **Output:** `print` writes to the system log: logcat on Android, Console on a Mac for iOS.
- **First start on Android:** it takes longer after every install or update, because Python's library is unpacked then.
- **Not possible on a phone:** `subprocess` and `multiprocessing`, `tkinter`, and installing packages while the app
  runs.

## Settings

All are optional. Put them into a file `python-mobile.config.ts` next to your app's `package.json`. Your editor then
completes them, and marks mistakes:

```ts
import { defineConfig } from 'python-mobile-react-native/config';

export default defineConfig({
  exclude: ['**/tests', 'twisted/conch/ssh'],
  sources: false,
  developerTools: false,
  ios: { minimumVersion: '17.0' },
});
```

| | |
| --- | --- |
| `projectDir` | The folder with your Python code. By default `python` |
| `exclude` | Files and folders of the Python packages to leave out. `*` stands for any part of a name, `**` for any folders. Compiled modules that match go too, and a pattern that matches nothing gives a warning |
| `sources` | `false` leaves out the `.py` files of Python's library and of the packages. Python runs the compiled `.pyc` files next to them anyway. Error messages then name file and line, but don't show the line itself |
| `developerTools` | `false` leaves out `pdb`, `profiling`, `unittest` and other parts of Python's library for developers. `doctest` and `cProfile` need them |
| `ios.minimumVersion` | For packages that need a newer iOS, such as numpy. The build says which. Your app then has to need it too |

After a change, build the app again for Android, and run `npx pod-install` for iOS, or `npx react-native spm update`
with the Swift Package Manager.

The file needs Node.js 22.18 or later. With an older one, write it in JavaScript as `python-mobile.config.js`. The
settings can also be in the app's `package.json`, without any file:

```json
{
  "python-mobile": {
    "exclude": ["**/tests"],
    "sources": false
  }
}
```

### Make the app smaller

`exclude`, `sources` and `developerTools` leave out what most apps never use. Without them, everything stays in. With
Scrapy and its 47 packages, an app takes about 40 % less on the phone. The
[documentation](https://python-mobile.github.io/guide/app-size) has all numbers. Test your app afterwards: a module
that is missing shows up only when your code imports it.

## Where the files come from

| | First | If that fails |
| --- | --- | --- |
| Android | Maven Central | the release on GitHub |
| iOS | the release on GitHub | |

`python-mobile.json` names the version, and the checksums of the files for iOS. One that doesn't match is refused.

On Android, Gradle asks GitHub only if Maven Central doesn't have the version. If your network can't reach Maven
Central at all, put `pythonMobile.source=github` into `android/gradle.properties`.

## Licence

[MIT](LICENSE). The apps that you build also contain CPython and other software: see python-mobile's
[notices](https://github.com/unofficialmohit/python-mobile/blob/main/THIRD_PARTY_NOTICES.md).
