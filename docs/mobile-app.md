# Test and release Tarkeeb on Android and iOS

Keep all native app instructions here, including build settings, testing, signing, and releases.
For the web editor's touch layout, see the [phone design notes](mobile-plan.md).

**Automatic mobile builds and tests are paused.** Pushes and pull requests no longer run
[the mobile workflow](../.github/workflows/mobile.yml). Run it manually when you need a build.
The [web and API deployment](deployment.md) still runs on pushes to `master`.
Neither workflow publishes an app to a store.

## Get a build

1. Sign in to GitHub. Open [Actions → mobile](https://github.com/stdcout1/tarkeebtool/actions/workflows/mobile.yml).
2. Choose **Run workflow** and select the branch to test, normally `master`.
   With GitHub CLI, run `gh workflow run mobile.yml --ref master` from the repository root.
3. Check the commit on the run. Wait for **coverage**, **android**, **ios**, and **proof** to pass.
4. Download the artifact below and extract the GitHub ZIP. If the download has expired,
   start a new run. A web deployment does not update the code on an installed phone.

| What you want | Artifact | File inside |
| --- | --- | --- |
| Install on Android | `Tarkeeb-Android-debug` | `Tarkeeb.apk` |
| Prepare a signed Google Play upload | `Tarkeeb-Android-unsigned` | `app-release.aab` |
| Try an iPhone on a Mac | `Tarkeeb-iOS-simulator` | `Tarkeeb.app.zip` |

The [original verified run](https://github.com/stdcout1/tarkeebtool/actions/runs/50407784765)
has the [APK](https://github.com/stdcout1/tarkeebtool/actions/runs/50407784765/artifacts/17275651904),
[unsigned bundle](https://github.com/stdcout1/tarkeebtool/actions/runs/50407784765/artifacts/17275369791),
and [simulator build](https://github.com/stdcout1/tarkeebtool/actions/runs/50407784765/artifacts/17276013197)
for `b08ade1`. These predate the merge with `master` and expire on March 18, 2027.
Build the current commit for release.

## Install on a device

**Use a test account.** The installed apps connect to the live server at
`https://tarkeeb.nasirk.ca/api`. Signing in, opening books, and saving require a connection.
There is no offline edit queue. Wait for **Saved** before quitting.

### Android

Use Android 8 or later with an up-to-date Android System WebView. You do not need a Play account.

1. Open `Tarkeeb.apk` on the phone. If prompted, allow installation from the app you used to
   open it. Turn that permission off after installation.
2. Alternatively, enable USB debugging, authorize the connected computer, and run
   `adb install -r Tarkeeb.apk` from the extracted folder.

Each GitHub runner uses a new debug key. If Android rejects an update with a mismatched
signature, confirm your work is saved on the website before uninstalling the old app.
Uninstalling clears local data. The release bundle is not an installable APK.

### iPhone or iPad

- **Simulator, free.** On a Mac with Xcode, open an iPhone in Simulator.
  Unzip `Tarkeeb.app.zip` and drag `Tarkeeb.app` into Simulator. It cannot run on a physical phone.
- **Your own device, free.** [Build from source](#build-from-source) on a Mac.
  Sign in to Xcode with your Apple Account. Select the **App** target, open
  **Signing & Capabilities**, and choose your **Personal Team** with automatic signing.
  Connect your device, trust the Mac, and enable Developer Mode if prompted.
  Select the device and press **Run**. [Free provisioning](https://developer.apple.com/support/compare-memberships/)
  expires after seven days. Rebuild and reinstall to continue testing.
- **TestFlight, no Mac needed by testers.** A developer must [upload a signed device build](#testflight-and-the-app-store)
  first. Install TestFlight on the phone and accept the invitation. The current workflow only
  compiles the device target without signing. It does not produce an installable IPA.

## Build from source

Use Node 24 and npm 11. From a clean checkout of the commit you want to test, run:

```sh
npm ci
npm run mobile:sync
```

Repeat `npm run mobile:sync` after changing the web client, plugins, or Capacitor configuration.
It builds `apps/web/dist` and copies the assets into both projects. Do not commit the copies.

- **Android.** Open `apps/web/android` in Android Studio with JDK 21 and Android SDK 37.
  Select a device and run the app. To build the APK and unsigned bundle from that directory,
  run `./gradlew :app:assembleDebug :app:bundleRelease`.
- **iOS.** On macOS with Xcode 26, run `open apps/web/ios/App/App.xcodeproj` from the
  repository root. Choose the **App** scheme and a device with iOS 16 or later.

## Check the app on a real phone

Run these checks on both platforms before inviting testers. CI uses an emulator and a simulator.

- [ ] Create a test account, sign in, open a book, and move between sentences.
- [ ] Split a word, choose a basic type, and add a role. Group words and draw a relation.
      Check Arabic letter joining, diacritics, and labels in the diagram.
- [ ] Try the ṣarf inspector and search the Grammar map.
- [ ] Edit a sentence and switch apps immediately. Return and check **Saved**.
      Reopen the sentence, undo an edit, and check the result on the website with the same account.
- [ ] Open **More**. On Android, Back should close the menu before leaving the sentence.
- [ ] Choose **More → Export → Analysis**. Share the JSON and check the Arabic text.
- [ ] Rotate the phone. Check that the notch clears the toolbar and the keyboard leaves the
      focused field visible.
- [ ] Sign out and relaunch. Check that the sign-in form appears. Sign in with another
      test account and check that it cannot see the first learner's edits.

## Prepare a store release

These are release requirements, not tasks that the build workflow completes.
Check the stores' current policies and fees before submitting.

- [ ] Confirm the [server deployment](deployment.md) includes the account check in
      [the analysis route](../apps/api/src/routes/analyses.ts). A save with a stale `ownerId`
      must return HTTP 409. Older servers accept the write without checking the account.
- [ ] Add account and associated data deletion. Tarkeeb offers account creation.
      [Apple](https://developer.apple.com/support/offering-account-deletion-in-your-app/) requires
      a way to start deletion inside the app. [Google](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
      also requires a public web page where users can request deletion without the app.
- [ ] Publish a privacy policy and link it in the app and both listings.
      Complete [Google Data safety](https://support.google.com/googleplay/android-developer/answer/10144311?hl=en)
      and Apple App Privacy using what the app and server actually collect.
      The iOS privacy manifest does not replace these disclosures.
- [ ] Prepare current screenshots, descriptions, support contact, age or content ratings,
      and a working demo account for review. Put the credentials only in the review forms.
- [ ] Confirm the package and bundle ID `ca.nasirk.tarkeeb` belongs to the right accounts.
      Increase Android `versionCode` in [app/build.gradle](../apps/web/android/app/build.gradle)
      and the iOS **Build** number in Xcode for subsequent uploads. Set the public version on both.
- [ ] Run the manual workflow for the release commit and repeat the phone checks on signed builds.

### Google Play

1. [Register for Play Console](https://play.google.com/console/signup) and complete verification.
   The [registration fee](https://support.google.com/googleplay/android-developer/answer/6112435?hl=en)
   is USD 25 once. Create **Tarkeeb** and enroll in Play App Signing.
2. Follow [Android's signing guide](https://developer.android.com/studio/publish/app-signing)
   to create an upload key. Back up the keystore and password securely outside the repository.
   Use the existing upload key for later releases.
3. Sign the fresh `app-release.aab` with the JDK's `jarsigner`, not `apksigner`.
   Replace the keystore path and alias below. Enter passwords at the prompt.

   ```sh
   jarsigner -keystore /path/to/upload.jks -signedjar Tarkeeb-signed.aab app-release.aab upload
   jarsigner -verify Tarkeeb-signed.aab
   ```

4. Upload `Tarkeeb-signed.aab` to **Internal testing**. Invite testers and install from Play.
   Complete the listing, app access instructions, and policy forms.
5. If your personal account was created after November 13, 2023, run a **closed test** with
   at least 12 testers continuously opted in for 14 days. Internal testing does not count.
   [Apply for production access](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
   and describe the feedback and fixes.
6. Promote the tested release to **Production**, review the countries and rollout, and submit it.

### TestFlight and the App Store

1. Join the [Apple Developer Program](https://developer.apple.com/programs/enroll/).
   The annual fee is USD 99 or the local equivalent, subject to eligibility for a waiver.
2. Register the bundle ID and create **Tarkeeb** in [App Store Connect](https://appstoreconnect.apple.com/).
3. In Xcode, choose the paid signing team and enable automatic signing. Choose a generic iOS
   device destination, not Simulator. Select **Product → Archive**. In Organizer, choose
   **Distribute App → App Store Connect** and [upload the build](https://developer.apple.com/help/app-store-connect/manage-builds/upload-builds/).
4. Answer the export compliance questions. Assign the processed build to a
   [TestFlight](https://developer.apple.com/help/app-store-connect/test-a-beta-version/testflight-overview/)
   group. Start with internal testers. External testing can require Beta App Review.
5. Select the tested build for the App Store version. Complete the listing, privacy details,
   and review notes. Describe the interactive Arabic editor and native sharing.
   [Submit for review](https://developer.apple.com/help/app-store-connect/manage-submissions-to-app-review/submit-an-app/)
   and choose when to release the approved version.

### If you automate distribution later

A GitHub-hosted macOS runner can archive and upload to TestFlight without a local Mac.
Add this as a separate, protected release workflow, not a pull request job.
Run checks on the release tag first. Use protected GitHub environment secrets for signing
credentials and store API keys. Upload only to Play internal testing and TestFlight by default.
Require manual approval for public submission. No signing or upload automation exists today.

## Reproduce the automated checks

Use the worktree's devenv test database. Do not overlap the API and Playwright suites.
Both reset that database. For Python, install `tests/python/requirements.txt` in a Python 3.14
virtual environment. Add `kcov` 43 to your path.

```sh
npm run coverage
npm run coverage:python
npm run coverage:shell
npm run coverage:check
npm run e2e -w @tarkeeb/web
```

After `npm run mobile:sync`, run the native suites. Both launch the bundled client
and intercept API traffic on the device. They do not use production accounts.

- Start an Android emulator. CI uses API 35. Run `bash apps/web/android/verify.sh`.
  The test build uses a separate application ID ending in `.coverage`.
- With an iOS simulator runtime installed on macOS, run `bash apps/web/ios/verify.sh`.
  The script creates a simulator and deletes it after the tests.

| Scope | Required coverage | Artifact |
| --- | --- | --- |
| TypeScript in core, database, API, web client, schema, and command-line tools | Vitest V8, 100% lines, branches, functions, and statements per file | `coverage` |
| Python tools in `data` and `docs/tarkib-spec` | coverage.py, 100% statements and branches | `coverage` |
| Worktree scripts in `scripts` | kcov, 100% executable lines in a sandbox | `coverage` |
| Android app module | JaCoCo, 100% lines, branches, instructions, methods, and classes | `Android-test-reports` |
| Swift sources in the iOS app target | Xcode, 100% executable lines | `iOS-test-coverage` |

The **proof** job checks the reported files against tracked application and tool sources.
It excludes tests, benchmarks, build and verification scripts, project configuration,
third-party code, and assets. Playwright checks behavior separately. Its phone projects
simulate the OS callbacks in `e2e/phone/native.spec.ts`. They do not measure native coverage.

To verify an existing run, check out its commit. Set `RUN_ID` to the last number in its Actions URL:

```sh
reports=$(mktemp -d)
gh run download "$RUN_ID" -D "$reports" -n coverage -n Android-test-reports -n iOS-test-coverage
python3 tests/coverage-inventory.py --artifacts "$reports"
```

A missing file, duplicate, or missed count fails the check. Without `--artifacts`,
the script checks the local TypeScript, Python, and shell reports only.

## Resume automatic mobile builds

To undo the pause, replace the manual-only `on` block in
[mobile.yml](../.github/workflows/mobile.yml) with the previous triggers below.
Drop the `mobile-app` branch from the list if it has been retired.

```yaml
on:
  push:
    branches: [mobile-app, master]
  pull_request:
    branches: [master]
  workflow_dispatch:
```

After merging that change, check that a push to `master` starts **mobile**.
Do not change [deploy.yml](../.github/workflows/deploy.yml) to resume mobile builds.

## How the native apps work

The framework council chose Capacitor 9. Each app bundles the Vite build, Arabic fonts,
diagram editor, and Grammar map worker. This keeps one touch editor instead of porting it
to Expo or Flutter. A hosted WebView would give remote code access to native plugins.

The [client bridge](../apps/web/src/app/mobile.ts) sends requests only to the production
HTTPS API. Android uses OkHttp 5 and private preferences. iOS uses URLSession and Keychain.
Neither returns session headers to JavaScript. Browsers still use same-origin fetch.
The apps share exports through the system share sheet. Android Back dismisses sheets before
leaving the screen.

Saves run in order. Switching apps requests a save. Sign-out waits for pending saves,
and reopening a sentence waits for its latest history. The server uses the session to
authorize writes and the submitted learner ID to detect account changes.
See the [original verification log](mobile-decisions.tsv) for the implementation evidence.
