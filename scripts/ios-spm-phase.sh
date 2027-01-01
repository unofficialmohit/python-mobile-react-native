#!/bin/sh
# Build phase of an app that uses the Swift Package Manager. Stops the build if the app would get other Python packages
# than the ones it asks for, and then does the same as with CocoaPods. spm-plugin.js writes the variables to a file.
set -e

if [ "$ENABLE_USER_SCRIPT_SANDBOXING" = "YES" ]; then
  echo "error: Python modules can't be copied while the build setting \"User Script Sandboxing\" is on. Set it to No."
  exit 1
fi

check() {
  copy="$PYTHON_MOBILE_PREPARED_DIR/$(basename "$1")"
  if [ -e "$1" ] || [ -e "$copy" ]; then
    if ! cmp -s "$1" "$copy"; then
      echo "error: $1 has changed. Run \`npx react-native spm update\`, and then build again."
      exit 1
    fi
  fi
}
check "$PYTHON_MOBILE_PACKAGE_DIR/python-mobile.json"
check "$PYTHON_MOBILE_PROJECT_DIR/requirements.txt"
check "$PYTHON_MOBILE_PROJECT_DIR/pylock.ios.toml"

exec /bin/sh "$PYTHON_MOBILE_PACKAGE_DIR/scripts/ios-copy-modules.sh"
