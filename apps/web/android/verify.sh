#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

# AGP instruments the app, runs AndroidJUnitRunner and reports only this module's classes.
# Use a separate application ID so the tests never share a session with the installed app.
./gradlew -Pcoverage :app:createDebugAndroidTestCoverageReport

python3 - <<'PY'
from pathlib import Path
import xml.etree.ElementTree as ET

report, = Path('app/build/reports/coverage').glob('**/connected/report.xml')
root = ET.parse(report).getroot()
print(f"JaCoCo report: {report}")
source = Path('app/src/main')
expected = {p.relative_to(source / lang).as_posix() for lang in ('java', 'kotlin')
            for p in (source / lang).rglob('*') if p.suffix in ('.java', '.kt')}
reported = set()
for package in root.findall('package'):
    for file in package.findall('sourcefile'):
        name = package.get('name') + '/' + file.get('name')
        reported.add(name)
        for line in file.findall('line'):
            if int(line.get('ci')) == 0 or int(line.get('mb')):
                print(f"{name}:{line.get('nr')}: uncovered line or branch")

if not expected or expected - reported:
    raise SystemExit(f'Missing production sources in {report}: {expected - reported}')
failed = False
for metric in ('LINE', 'BRANCH', 'INSTRUCTION', 'METHOD', 'CLASS'):
    counter = root.find(f"counter[@type='{metric}']")
    covered, missed = int(counter.get('covered')), int(counter.get('missed'))
    print(f'{metric}: {covered}/{covered + missed}')
    failed |= not covered or missed != 0
if failed:
    raise SystemExit('Android requires 100% coverage of the app module')
PY
