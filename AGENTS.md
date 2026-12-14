# AGENTS.md — WebMCP Screen Draw

Router for the webmcp-screen-draw repository. Read the linked docs before
broad searches. This setup follows the standard documentation pattern used
across Alex's repos (AGENTS router, coding standards, file-structure map,
knowledge graph, numbered wiki).

## Identity and scope

WebMCP Screen Draw is a Manifest V3 Chrome extension that lets AI agents
annotate a live webpage. A single content script (`draw-overlay.js`) is
injected into every page at `document_start` in the MAIN world, mounts a
click-through full-screen canvas, and registers two
[WebMCP](https://webmachinelearning.github.io/webmcp/) tools on
`document.modelContext`: `draw_shape` and `clear_drawing`. Agents draw
viewport shapes (rect, circle, line, path, arrow, text) and
element-anchored callouts that follow scrolling and layout changes.

Hard rules:

- **One file, no build, no dependencies.** The extension is
  `draw-overlay.js` + `manifest.json`, loaded unpacked. No bundler, no
  transpiler, no npm packages, no network requests, no storage, no
  background service worker. A change that needs any of those is a design
  change, not a patch — stop and document it in the wiki first.
- **The tool contract is the public API.** Tool names, input fields,
  bounds, result shapes, and error-as-value behavior are consumed by
  agents; changing them is a breaking change and updates
  [docs/wiki/02-Tool-Contract.md](docs/wiki/02-Tool-Contract.md) and the
  README in the same commit.
- **The overlay is a guest on the page.** It never consumes page events
  (Escape clears without `preventDefault`), never blocks input
  (`pointer-events: none`), and a failed initialization rolls back
  completely — no half-registered tools, no orphaned canvas — so a later
  retry can succeed.
- **Everything an agent supplies is untrusted input.** All tool inputs are
  validated and bounded before use (see the standards file). Text is
  rendered literally, never interpreted.

## Documentation index

- [README.md](README.md): installation, the three-callout walkthrough,
  the tool reference, behavior and limitations.
- [docs/CODING-STANDARDS.md](docs/CODING-STANDARDS.md): mandatory coding
  standards for this repo.
- [docs/FILE-STRUCTURE.md](docs/FILE-STRUCTURE.md): canonical repo map.
- [docs/knowledge-graph.md](docs/knowledge-graph.md): human index for
  [docs/knowledge-graph.json](docs/knowledge-graph.json).
- [docs/wiki/01-Architecture.md](docs/wiki/01-Architecture.md),
  [02-Tool-Contract.md](docs/wiki/02-Tool-Contract.md),
  [03-Testing.md](docs/wiki/03-Testing.md), and
  [04-Demo-and-Setup.md](docs/wiki/04-Demo-and-Setup.md).

## Build and test

There is no build step. Development checks are:

```bash
node --check draw-overlay.js
node --test tests/overlay.test.cjs
```

The suite (15 tests) runs the real content script in a simulated DOM/canvas
harness under Node's built-in test runner; see
[docs/wiki/03-Testing.md](docs/wiki/03-Testing.md).

CI: **none.** This repo has no CI workflow; the local checks above are the
verification of record. No done claim without their output. Native WebMCP
discovery and visual rendering additionally require a manual smoke test in
a WebMCP-compatible browser — the Node suite cannot prove those.

## Zero-drift rule

A commit that adds, moves, renames, or changes files or the tool contract
must update, in that same commit:

- [docs/FILE-STRUCTURE.md](docs/FILE-STRUCTURE.md) when the tree changes,
- [docs/knowledge-graph.json](docs/knowledge-graph.json) and
  [docs/knowledge-graph.md](docs/knowledge-graph.md) — every added file
  gets a node (or joins an existing node's `modules`),
- the affected `docs/wiki/*.md` pages,
- [README.md](README.md) when user-visible behavior or the tool
  reference changes.

Process is **Implement -> Test -> Document**. No done claim without test
evidence (local check output) and updated docs.
