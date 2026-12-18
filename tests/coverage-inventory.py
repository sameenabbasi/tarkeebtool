"""Check local coverage, or reconcile all three downloaded reports with the Git index."""
import argparse
import json
import subprocess
import sys
from pathlib import Path
from xml.etree import ElementTree


def require(condition, message):
    if not condition:
        sys.exit(message)


def sources(*extensions):
    paths = subprocess.check_output(['git', 'ls-files', '-z', '--', *('*.' + ext for ext in extensions)])
    return {path for path in map(Path, paths.decode().split('\0')[:-1]) if is_source(path)}


def is_source(path):
    if path.parts[0] in ('skills', 'tests') or '.test.' in path.name:
        return False
    if {'test', 'e2e', 'bench', 'AppTests', 'androidTest'}.intersection(path.parts):
        return False
    return path.as_posix() not in {
        'apps/api/vitest.config.ts', 'apps/web/playwright.config.ts', 'apps/web/vite.config.ts',
        'packages/db/drizzle.config.ts', 'apps/web/src/test-setup.ts',
        'apps/web/android/verify.sh', 'apps/web/ios/verify.sh',
        'apps/web/ios/App/CapApp-SPM/Package.swift',
        'apps/web/ios/App/CapApp-SPM/Sources/CapApp-SPM/CapApp-SPM.swift',
    }


def check(label, reported, expected):
    measured = set()
    for path in map(Path, reported):
        if path.is_absolute():
            # V8 and xccov include the runner's absolute checkout path.
            matches = [p for p in expected if path.parts[-len(p.parts):] == p.parts]
            require(len(matches) == 1, f'{label}: unexpected or ambiguous source {path}')
            path, = matches
        require(path in expected, f'{label}: unexpected source {path}')
        require(path not in measured, f'{path}: counted twice')
        measured.add(path)
    require(measured == expected, f'{label}: missing {sorted(expected - measured)}')
    print(f'{label}: {len(measured)} files accounted for')
    return len(measured)


def typescript(root):
    measured = []
    totals = dict.fromkeys(('lines', 'branches', 'functions', 'statements'), 0)
    for workspace in ('apps/api', 'apps/web', 'packages/core', 'packages/db'):
        summary = json.loads((root / workspace / 'coverage/coverage-summary.json').read_text())
        del summary['total']
        for name, report in summary.items():
            measured.append(name)
            for metric in totals:
                counts = report[metric]
                require(counts['covered'] == counts['total'], f'{name} {metric}: {counts}')
                totals[metric] += counts['total']
    count = check('TypeScript', measured, sources('ts', 'tsx', 'mts', 'cts', 'js', 'jsx', 'mjs', 'cjs'))
    for metric, total in totals.items():
        require(total, f'No {metric} measured')
        print(f'  {metric}: {total}/{total}')
    return count


def python(root):
    report = json.loads((root / 'coverage/python.json').read_text())
    require(report['meta']['branch_coverage'], 'Run coverage.py with --branch')
    for name, file in report['files'].items():
        require(not file['missing_lines'] and not file['missing_branches'] and not file['excluded_lines'],
                f'{name}: incomplete coverage')
    count = check('Python', report['files'], sources('py'))
    for metric in ('covered_lines', 'covered_branches'):
        total = report['totals'][metric]
        require(total, f'No {metric} measured')
        print(f'  {metric}: {total}/{total}')
    return count


def shell(root):
    classes = ElementTree.parse(root / 'coverage/shell.xml').findall('.//class')
    count = check('Bash', [Path('scripts', c.get('filename')) for c in classes], sources('sh'))
    lines = [line for c in classes for line in c.findall('lines/line')]
    require(lines and all(int(line.get('hits')) for line in lines), 'Uncovered shell lines')
    print(f'  lines: {len(lines)}/{len(lines)}')
    return count


def android(artifacts):
    report, = (artifacts / 'Android-test-reports').rglob('report.xml')
    root = ElementTree.parse(report)
    expected = sources('java', 'kt')
    main = Path('apps/web/android/app/src/main')
    files = []
    for package in root.findall('package'):
        for file in package.findall('sourcefile'):
            candidates = [main / lang / package.get('name') / file.get('name') for lang in ('java', 'kotlin')]
            source, = expected.intersection(candidates)
            files.append(source)
    count = check('Android', files, expected)
    for metric in ('LINE', 'BRANCH', 'INSTRUCTION', 'METHOD', 'CLASS'):
        counter = root.find(f"counter[@type='{metric}']")
        covered, missed = int(counter.get('covered')), int(counter.get('missed'))
        require(covered and not missed, f'Android {metric}: {missed} missed')
        print(f'  {metric.lower()}: {covered}/{covered}')
    return count


def ios(artifacts):
    report, = (artifacts / 'iOS-test-coverage').rglob('coverage.json')
    app, = [t for t in json.loads(report.read_text())['targets'] if t['name'] == 'App.app']
    count = check('iOS', [f['path'] for f in app['files']], sources('swift'))
    for entry in [app, *app['files']]:
        require(entry['coveredLines'] == entry['executableLines'] > 0, f"{entry['name']}: incomplete coverage")
    print(f"  lines: {app['coveredLines']}/{app['executableLines']}")
    return count


parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--artifacts', type=Path, help='directory from gh run download, including native reports')
artifacts = parser.parse_args().artifacts
root = artifacts / 'coverage' if artifacts else Path.cwd()
total = typescript(root) + python(root) + shell(root)
if artifacts:
    total += android(artifacts) + ios(artifacts)
print(f'{total} tracked application and tool files. No coverage misses.')
