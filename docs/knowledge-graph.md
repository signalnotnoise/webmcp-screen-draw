# Knowledge graph — WebMCP Screen Draw

Human index for [knowledge-graph.json](knowledge-graph.json). Standards:
[CODING-STANDARDS.md](CODING-STANDARDS.md). Router:
[../AGENTS.md](../AGENTS.md). User-facing contract: [../README.md](../README.md).

Update rule: any commit that adds, moves, renames, or changes a file or
the tool contract updates this graph, [FILE-STRUCTURE.md](FILE-STRUCTURE.md),
and the affected wiki pages **in the same commit**. A file that exists but
is in no node is drift. Every `dependsOn` edge must appear in the target's
`usedBy`, and vice versa; the JSON is checked for pairwise consistency
when it changes.

## Shape

```mermaid
flowchart TD
  manifest["manifest.json: MV3 wiring"]
  overlay["draw-overlay.js: overlay + tools"]
  tests["tests/overlay.test.cjs"]
  docs["Docs: README, AGENTS, wiki"]
  manifest --> overlay
  tests --> overlay
```

## Where to find things

| Task | Location |
| --- | --- |
| Install and use the extension | [../README.md](../README.md) |
| Injection lifecycle, render loop, anchor tracking | [wiki/01-Architecture.md](wiki/01-Architecture.md) |
| The `draw_shape` / `clear_drawing` contract and bounds | [wiki/02-Tool-Contract.md](wiki/02-Tool-Contract.md) |
| The overlay engine itself | `draw-overlay.js` — guard/readiness, `normalize`, `scene`, `render`, tool definitions, registration with rollback |
| Page wiring (`run_at`, `world`, `matches`) | `manifest.json` |
| How behavior is verified | [wiki/03-Testing.md](wiki/03-Testing.md) |
| Coding rules | [CODING-STANDARDS.md](CODING-STANDARDS.md) |
| Whole-tree map | [FILE-STRUCTURE.md](FILE-STRUCTURE.md) |

The graph is small because the repo is small: one runtime file, one
manifest, one test file, one docs set. It grows a node when the repo
grows a module — for example, if the overlay ever splits into multiple
content scripts, each becomes a node in the same commit that splits it.

## Engineering standards audit

The overlay node now includes known-field retention, a 256-character color
bound, object-only clearing, and initialization cleanup across canvas and
listener setup. The tests node covers 15 passing behavior tests, including
validation boundaries, unused payloads, and render-loop lifecycle. The
contract and testing wiki pages record the changed inputs and browser-only
verification gaps. No dependencies, runtime files, or build steps were added.
