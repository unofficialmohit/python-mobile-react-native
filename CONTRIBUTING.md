# Contributing

## Set up

You need Node.js as named in `.nvmrc`, and what React Native needs for the platform you work on.

```bash
corepack enable
yarn install
yarn example android
yarn example ios
```

## Test

| Command | What it checks |
| --- | --- |
| `yarn test` | The TypeScript side and the build scripts. Needs `python3`, because one test uses the real Python side |
| `yarn typecheck`, `yarn lint` | Types and style |
| `node scripts/self-test.js android <file.apk>` | The example app on the connected phone or emulator |
| `node scripts/self-test.js ios <folder.app>` | The example app on a simulator |

The self-test needs a release build of the example app. `.github/workflows/checks.yml` has the commands.

The example app uses CocoaPods. To try it with the Swift Package Manager, run
`npx react-native spm add --deintegrate` in `example/`. That changes its Xcode project, so don't commit the result.

## Where things are

| Folder | Contents |
| --- | --- |
| `src/` | The TypeScript API. `codec.ts` converts values |
| `python/` | The Python side of the bridge. It uses the same format as `codec.ts`, so change both |
| `android/`, `ios/` | The native module, which only passes texts on |
| `scripts/` | What runs during an app's build: settings, downloads, Python packages |
| `config.d.ts` | The types of the settings. `scripts/lib/settings.js` reads and checks them |
| `scripts/spm-plugin.js` | Adds the library to apps that use the Swift Package Manager. The podspec does it for CocoaPods |
| `example/` | An app that tests everything on a device |
| `python-mobile.json` | The version of python-mobile, with its checksums. `yarn update-python-mobile` writes it |

## When python-mobile changes

`.github/workflows/python-mobile.yml` looks for changes every half hour, or at once if python-mobile reports one. It
builds and tests both platforms with every new commit. For a new release it also opens a pull request.

To test a change of python-mobile on your computer, name its folder. Build it first, as its
[docs](https://github.com/unofficialmohit/python-mobile/blob/main/docs/DEVELOPMENT.md) explain: `build-android` is
enough for Android, and iOS needs nothing if only Swift or C files have changed.

```bash
export PYTHON_MOBILE_DIR=~/path/to/python-mobile
```

## When React Native changes

`.github/workflows/react-native.yml` looks for a new version every six hours, a day after it came out, because Yarn
refuses newer packages. It moves this repository to that version, and builds and tests both platforms. If that works, it
publishes the next patch version of this library, **with everything that is on `main`**. So keep work that isn't ready
for a release on a branch.

If something fails, it opens an issue. A new series such as 0.90 can need changes of the example app first: see the
[Upgrade Helper](https://react-native-community.github.io/upgrade-helper/). Close the issue when they are on `main`, and
the workflow tries again.

To see whether a version works without publishing anything, choose Actions > React Native > Run workflow, and name it.

GitHub turns off schedules in a repository that had no activity for 60 days. The page of the workflow under Actions has
a button that turns it on again.

## Release

1. Set the version in `package.json`, describe it in `CHANGELOG.md`, and push to `main`.
2. Create a release on GitHub with the tag `v<version>`. `publish.yml` then publishes it to npm.

This works once npm knows the workflow: on npmjs.com, in the settings of the package, add a trusted publisher with the
repository `unofficialmohit/python-mobile-react-native` and the workflow `publish.yml`. npm offers that only for a
package that exists, so publish the first version by hand with `npm publish`.

For the pull requests about new versions, allow them under Settings > Actions > General > "Allow GitHub Actions to
create and approve pull requests".
