# File structure — WebMCP Screen Draw

This document is the canonical map of the repository. Architecture lives
in [wiki/01-Architecture.md](wiki/01-Architecture.md), the tool contract
in [wiki/02-Tool-Contract.md](wiki/02-Tool-Contract.md), and the
file/module map as data in the [knowledge graph](knowledge-graph.md).

## Storage boundaries

| Boundary | What it owns | Versioned by |
|---|---|---|
| This GitHub repository | Extension source, manifest, tests, docs | Git commit |
| The user's browser profile | The loaded unpacked extension | Nothing; reload from the repo |
| Web pages at runtime | Annotation state, in the content script's memory only | Nothing; navigation or reload clears it |

The extension itself stores nothing: no extension storage, no network,
no files. There is no build output — the repo directory is the extension.

## Tracked tree

```text
webmcp-screen-draw/
├── AGENTS.md                         Router + mandatory rules
├── CLAUDE.md                         Pointer to AGENTS.md
├── LICENSE                           MIT license for repository software
├── README.md                         Installation, walkthrough, tool reference, limitations
├── manifest.json                     MV3 manifest: one content script, <all_urls>, document_start, MAIN world
├── draw-overlay.js                   The content script: overlay canvas, annotation engine, WebMCP tools
├── tests/
│   └── overlay.test.cjs              Node suite (15 tests): real script in a simulated DOM/canvas harness
└── docs/
    ├── CODING-STANDARDS.md           Detailed coding policy and enforcement
    ├── FILE-STRUCTURE.md             This canonical layout
    ├── knowledge-graph.json          Module graph as data
    ├── knowledge-graph.md            Human index for the knowledge graph
    ├── media/
    │   └── callout-tour.mp4           23-second native WebMCP tour in installed Chrome
    └── wiki/
        ├── 01-Architecture.md        Injection lifecycle, retained annotations, render loop, anchors
        ├── 02-Tool-Contract.md       draw_shape / clear_drawing contract, validation bounds, errors
        ├── 03-Testing.md             The vm harness, coverage, checks, and the browser smoke-test gap
        └── 04-Demo-and-Setup.md      Recorded environment, method, attribution, listing metadata
```

## Notes

- There is deliberately no `package.json`, lockfile, or CI workflow: the
  checks are two Node commands (see [../AGENTS.md](../AGENTS.md)), and
  adding any of those files is a design change that updates this map and
  the knowledge graph in the same commit.
- `draw-overlay.js` is the only runtime file. Everything else in the repo
  is the manifest that wires it into pages, the tests that verify it, documentation, licensing, or demo media.
