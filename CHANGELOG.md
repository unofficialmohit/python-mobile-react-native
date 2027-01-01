# Changelog

## Unreleased

- iOS apps can use the Swift Package Manager in place of CocoaPods, with React Native 0.88 or later.
- For iOS, python-mobile comes only from its release on GitHub. The build doesn't need Git anymore.

## 0.1.0

First version, with python-mobile 0.1.0 and CPython 3.15.3.

- `Python.call`, `Python.module`, `Python.run` and `Python.start`, with types for all values and errors.
- Python modules from the folder `python` of the app, and packages from its `requirements.txt`, on Android and iOS and
  without changes to native files.
