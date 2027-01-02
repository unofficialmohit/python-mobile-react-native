#!/bin/sh
# Build phase of the app. Copies its Python modules into it, together with the one of this library.
# The podspec sets the variables.
set -e

target="$TARGET_BUILD_DIR/$UNLOCALIZED_RESOURCES_FOLDER_PATH/python"
mkdir -p "$target"

if [ -d "$PYTHON_MOBILE_PROJECT_DIR" ]; then
  # The same rules as in CopyPythonModules.kt of python-mobile, which does this for Android.
  rsync -a --delete --delete-excluded \
    --exclude '.*' --exclude '__pycache__' --exclude '*.pyc' \
    --exclude '/requirements*.txt' --exclude '/pylock*.toml' \
    "$PYTHON_MOBILE_PROJECT_DIR/" "$target/"
fi
cp "$PYTHON_MOBILE_PACKAGE_DIR/python/python_mobile_react_native.py" "$target/"
