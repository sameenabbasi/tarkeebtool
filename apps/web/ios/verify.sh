#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

out=${RUNNER_TEMP:-${TMPDIR:-/tmp}}
work=$(mktemp -d "$out/tarkeeb-ios.XXXXXX")
# Use a fresh simulator so even Keychain and WebKit data are isolated from local installs.
read -r model runtime < <(xcrun simctl list runtimes --json | python3 -c '
import json, sys
runtimes = [r for r in json.load(sys.stdin)["runtimes"] if r["isAvailable"] and r["name"].startswith("iOS ")]
runtime = max(runtimes, key=lambda r: list(map(int, r["version"].split("."))))
phone = next(d for d in runtime["supportedDeviceTypes"] if d["name"].startswith("iPhone"))
print(phone["identifier"], runtime["identifier"])
')
phone=$(xcrun simctl create TarkeebTests "$model" "$runtime")
trap 'xcrun simctl delete "$phone"' EXIT
project=(-project App/App.xcodeproj -scheme App -derivedDataPath "$work/DerivedData")

# Hosted XCTest uses the simulator's default local ad-hoc identity for Keychain access.
xcodebuild "${project[@]}" -destination "platform=iOS Simulator,id=$phone" \
  -parallel-testing-enabled NO -enableCodeCoverage YES -resultBundlePath "$work/App.xcresult" test
xcrun xccov view --report --json "$work/App.xcresult" > "$work/coverage.json"
python3 - "$work/coverage.json" <<'PY'
import json, sys
from pathlib import Path

report = json.loads(Path(sys.argv[1]).read_text())
app, = [target for target in report['targets'] if target['name'] == 'App.app']
files = {Path(f['path']).resolve(): f for f in app['files']}
missing = set(Path('App/App').resolve().rglob('*.swift')) - files.keys()
for name, file in files.items():
    print(f"{name.name}: {file['coveredLines']}/{file['executableLines']}")
    for function in file['functions']:
        if function['coveredLines'] < function['executableLines']:
            print(f"  incomplete: {function['name']} (starts on line {function['lineNumber']})")
if missing:
    sys.exit(f'App sources missing from xccov: {missing}')
if not app['executableLines'] or app['coveredLines'] != app['executableLines']:
    sys.exit(f"App.app: {app['coveredLines']}/{app['executableLines']} lines; 100% required")
print(f"App.app: 100% ({app['executableLines']} lines)")
PY

# Publish a separate, unsigned simulator build without XCTest or coverage instrumentation.
xcodebuild "${project[@]}" -configuration Release -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO build
ditto "$work/DerivedData/Build/Products/Release-iphonesimulator/App.app" "$out/Tarkeeb.app"
