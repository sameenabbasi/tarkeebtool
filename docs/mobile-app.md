# Build and test Tarkeeb on a phone

The app bundles the same editor, Arabic fonts, and Grammar map as the website.
**Use a test account.** The installed app connects to `https://tarkeeb.nasirk.ca/api`.
Signing in, opening books, and saving changes require a connection.
The app has no offline edit queue. Wait for **Saved** before you quit.
If you reopen a sentence while its last save is in progress, the editor waits for the
updated undo history. Signing out also waits for pending saves.

## Try the builds from GitHub

1. Open a successful [mobile workflow run](https://github.com/stdcout1/tarkeebtool/actions/workflows/mobile.yml).
2. Download the artifact for your device. Extract the GitHub archive.
3. On Android, install `Tarkeeb.apk` from **Tarkeeb-Android-debug** with
   `adb install -r Tarkeeb.apk`. Use Android 8 or later with an up-to-date Android System WebView.
   Each hosted runner uses a new debug key. Android rejects an update signed with a different key.
4. On a Mac, open an iPhone in Simulator. Extract `Tarkeeb.app.zip` from **Tarkeeb-iOS-simulator**.
   Drag `Tarkeeb.app` into Simulator. This build cannot run on a physical iPhone.

For a physical iPhone, open the Xcode project below and select your signing team.
For Google Play, sign the release bundle in **Tarkeeb-Android-unsigned** with your upload key.
The workflow neither signs store releases nor submits them.

Before distributing the clients, deploy the matching API. It checks the account on
analysis saves and returns HTTP 409 if a different learner has since signed in.
Older servers accept the request but do not check that precondition.

## Build from source

Use Node 24 and npm 11. Run these commands in the repository root:

```sh
npm ci
npm run mobile:sync
```

Repeat `npm run mobile:sync` after changes to the web client, plugins, or Capacitor config.
The command builds `apps/web/dist` and copies the assets into both projects.
Do not commit those copies.

- **Android.** Open `apps/web/android` in Android Studio with JDK 21 and Android SDK 37.
  Select a device and run the app. To build both packages from the command line,
  run `./gradlew :app:assembleDebug :app:bundleRelease` in that directory.
- **iOS.** Open `apps/web/ios/App/App.xcodeproj` in Xcode 26 on macOS.
  Choose the **App** scheme and a device with iOS 16 or later. Run the app.
  For distribution, set the bundle ID and signing team before you archive.

## Verify the app

1. Sign in. Open a sentence, split a word, and choose a role.
2. Switch apps during an edit. Return to Tarkeeb and check that the edit saves.
   Reopen the sentence and verify the saved role.
3. Open **More**. On Android, press Back. The menu should close before you leave the sentence.
4. Select **More** then **Export** then **Analysis**. Open the shared JSON and check the Arabic text.
5. Turn the phone sideways. Check that the toolbar clears the notch and the keyboard leaves the
   focused field visible. Sign out and relaunch. The sign-in form should appear.

## Reproduce the automated checks

Use a worktree with its devenv test database. Do not run the API and Playwright suites at
the same time. Both reset the test database. For Python, create a virtual environment with
Python 3.14 and install `tests/python/requirements.txt`. Add `kcov` 43 to your path.

```sh
npm run coverage
npm run coverage:python
npm run coverage:shell
npm run coverage:check
npm run e2e -w @tarkeeb/web
```

Run the native checks after `npm run mobile:sync`. Both suites launch the bundled client
and intercept API traffic on the device. They do not use production accounts.

- Start an Android emulator. CI uses API 35. Run `bash apps/web/android/verify.sh`.
  The test build has a separate application ID ending in `.coverage`.
- On macOS, install an iOS simulator runtime. Run `bash apps/web/ios/verify.sh`.
  The script creates a simulator and deletes it when the tests finish.

Read the reports in the workflow artifacts. Each row below must pass independently.
A percentage in one row cannot compensate for a miss in another.

| Scope | Required coverage | Artifact |
| --- | --- | --- |
| TypeScript in core, database, API, web client, schema, and command-line tools | Vitest V8, 100% lines, branches, functions, and statements per file | `coverage` |
| Python tools in `data` and `docs/tarkib-spec` | coverage.py, 100% statements and branches | `coverage` |
| Worktree scripts in `scripts` | kcov, 100% executable lines in a sandbox | `coverage` |
| Android app module | JaCoCo, 100% lines, branches, instructions, methods, and classes | `Android-test-reports` |
| Swift sources in the iOS app target | Xcode, 100% executable lines | `iOS-test-coverage` |

The **proof** job checks all three reports against the tracked application and tool sources.
It excludes tests, benchmarks, build and verification scripts, project configuration,
third-party code, and assets. Playwright checks behavior separately. Its phone projects
simulate the OS callbacks in `e2e/phone/native.spec.ts`. They do not measure native coverage.

To check an existing run without an Android SDK or Xcode, use a checkout of the commit
shown on the run. Set `RUN_ID` to the number at the end of its GitHub Actions URL.
From the repository root, run:

```sh
reports=$(mktemp -d)
gh run download "$RUN_ID" -D "$reports" -n coverage -n Android-test-reports -n iOS-test-coverage
python3 tests/coverage-inventory.py --artifacts "$reports"
```

A missing file, a duplicate, or a missed count fails the check. The command without
`--artifacts` checks the local TypeScript, Python and shell reports only.
