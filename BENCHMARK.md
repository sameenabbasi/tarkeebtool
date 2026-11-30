# Benchmark: the ṣarf layer (branch `sarf-implmentation`)

## Approach

The ṣarf layer (registry 0.3, `docs/HANDOFF-sarf.md`) adds attributes, two table kinds and core
helpers. The question is whether any core hot path got slower: `classAncestry` and condition
evaluation are read on the iʿrāb, narrative and advisory paths, and `setTypeOp` now asks
`staleAttrs`. The shared harness (`packages/core/bench/core.bench.ts`, unchanged) times makeView,
checkIntegrity, scene, advisories, irab, narrative and applyOp on the eight spec examples.

Baseline: master's core (aa5671f), exported with `git archive` into a scratch folder that shares
this worktree's `node_modules`. Candidate: this branch. The two ran one after the other on the
same machine, with no other benchmark running (CLAUDE.md, "Parallel benchmarking rules").

## Command

```sh
# baseline, from the exported copy of aa5671f
cd <scratch>/bench-base/packages/core && npx vitest bench --run --reporter=json --outputFile=<scratch>/bench-base.json
# candidate
cd packages/core && npx vitest bench --run --reporter=json --outputFile=<scratch>/bench-sarf.json
```

(`npm run bench -- --reporter=json --outputFile=bench.json` is the same harness from the root.)

## Environment

| | |
|---|---|
| Commits | baseline aa5671f (master); candidate 0f2eab1 ("Ṣarf, foundation") |
| Node | v24.22.2 |
| Machine | 12th Gen Intel Core i7-1260P, 16 threads, Linux 6.18 |
| Load | load average 1.2–2.4 during the runs (an idle desktop session; no other benchmark) |
| Date | 2026-11-30 |

## Results, phase 1 (foundation)

Mean latency per hot path, averaged over the eight examples (µs). Ratio = branch / master.

| Hot path | master | branch | ratio |
|---|---|---|---|
| makeView | 10.8 | 10.7 | 0.99 |
| checkIntegrity (all views) | 105.3 | 102.7 | 0.98 |
| advisories | 87.0 | 86.3 | 0.99 |
| irab (word-by-word iʿrāb) | 126.6 | 126.3 | 1.00 |
| narrative (tarkīb) | 133.1 | 134.0 | 1.01 |
| scene (diagram layout) | 340.3 | 339.9 | 1.00 |
| applyOp ×12 … ×96 (with integrity check) | 729 … 38 994 | 680 … 38 476 | 0.93 – 1.00 |

Everything is within run-to-run noise: the foundation costs nothing measurable. Final numbers
for the whole branch (with the leaf advisories and the «الصرف» projection) are taken again at the
end, the same way.
