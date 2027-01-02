# Changelog

## 0.3.0

With python-mobile 0.3.0.

- Python code learns when the app goes to the background and when it comes back, without React Native's `AppState`:
  `on_pause` and `on_resume` in `python_mobile.lifecycle` call any function then. On an iPhone, a server needs this: iOS
  closes its port when the phone is locked. The README shows how to run a server.
- Fixed: on Android, `./gradlew assembleRelease` failed with "Direct local .aar file dependencies are not supported when
  building an AAR" if `sources` or `developerTools` was `false`. `./gradlew :app:assembleRelease` worked.

## 0.2.0

With python-mobile 0.2.0.

- Three new settings make an app smaller, on Android and iOS. Without them, everything stays in as before.
  - `exclude` leaves out files and folders of the Python packages, such as `**/tests`.
  - `sources: false` leaves out the `.py` files and keeps the compiled ones, which are all that Python needs.
  - `developerTools: false` leaves out the parts of Python's library for developers, such as `pdb` and `unittest`.
- Settings can be in TypeScript: `python-mobile.config.ts` with `defineConfig`. `package.json` still works.
- A misspelt setting stops the build with a message. Before, it was ignored.
- The first start after an install or update is about twice as fast on Android.
- Fixed: on Android, an app could fail with `ModuleNotFoundError` at every start after an update, if Android had
  stopped it while it deleted the files of an older version.
- With the Swift Package Manager, the build also notices when the settings have changed.
- The Android part uses python-mobile's Gradle plugin, which needs no changes in your app.

## 0.1.2

- iOS apps can use the Swift Package Manager in place of CocoaPods, with React Native 0.88 or later.
- For iOS, python-mobile comes only from its release on GitHub. The build doesn't need Git anymore.

## 0.1.0

First version, with python-mobile 0.1.0 and CPython 3.15.3.

- `Python.call`, `Python.module`, `Python.run` and `Python.start`, with types for all values and errors.
- Python modules from the folder `python` of the app, and packages from its `requirements.txt`, on Android and iOS and
  without changes to native files.
