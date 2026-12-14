# WebMCP Screen Draw

A lightweight Manifest V3 Chrome extension that lets AI agents point out things on a live webpage. Draw highlights, arrows, and text, or attach labeled callouts to elements that follow scrolling and layout changes. The overlay is click-through. **Press Escape to dismiss all annotations.**

## Demo

[Watch the 23-second native Chrome tour](docs/media/callout-tour.mp4): an agent
introduces Webb, highlights its sunshield and optics, and scrolls while the
callouts follow their targets. Recorded in the maintainer's installed Chrome
using the unpacked extension and native WebMCP discovery/execution—no shim or
manual source injection. [Exact setup](docs/wiki/04-Demo-and-Setup.md).

## Installation

1. Load this folder using **Load unpacked** in `chrome://extensions` with **Developer mode** enabled.
2. Use a browser and agent integration that supports `document.modelContext.registerTool` from [WebMCP](https://webmachinelearning.github.io/webmcp/).
3. Reload the extension after code changes, then refresh the webpage.

**Verified setup:** Google Chrome **159.0.8154.58** on Linux with
`chrome://flags/#enable-webmcp-testing` enabled, the extension loaded unpacked,
and Codex (gpt-6-astra) using Chrome DevTools MCP/CLI **1.16.0** with
`--autoConnect`; remote debugging was enabled at
`chrome://inspect/#remote-debugging`. [Connection steps and smoke-test results](docs/wiki/04-Demo-and-Setup.md).

The extension supplies drawing tools, not an agent or page inspection capability. Your agent must obtain selectors or viewport coordinates through its own page inspection tools. Unsupported browsers do not get an overlay. Pages can block registration through Permissions Policy; initialization failures are reported in the page console.

## A three-callout walkthrough

On a page with unique elements `#search`, `#filters`, and `#save`, ask your agent to call `draw_shape` with each of these inputs (replace selectors with ones from your page):

```json
{"id":"tour-search","shape":"callout","selector":"#search","text":"1. Search for the item you need"}
```

```json
{"id":"tour-filters","shape":"callout","selector":"#filters","text":"2. Narrow the results with these filters","placement":"right","color":"#2563eb"}
```

```json
{"id":"tour-save","shape":"callout","selector":"#save","text":"3. Save your changes here","placement":"top","color":"#16a34a"}
```

Each callout draws an outline around its element and an arrow from its label to the target. Scroll or resize to see it follow. Reuse an ID with a complete new annotation to replace that step. Call `clear_drawing` with `{"id":"tour-search"}` to remove one step, or `{}` to remove everything. Escape also clears everything without consuming the page's keyboard event.

## Tools

### `draw_shape`

Adds an annotation, or replaces the annotation with the same `id`.

- **`shape`** (required): `rect`, `circle`, `line`, `path`, `arrow`, `text`, or `callout`.
- **`id`**: Optional nonempty string, up to 128 characters. Generated if omitted; returned in the result. Replacement is complete, not a partial update.
- **`color`**: CSS color string of at most 256 characters, default `#ff3b30`.
- **`lineWidth`**: 1–50 CSS pixels, default `3`.
- **`x`, `y`**: Viewport coordinates, default `0`. Rectangle origin, circle center, line/arrow start, or text label's preferred top-left.
- **`width`, `height`**: Positive rectangle dimensions, default `100`.
- **`radius`**: Positive circle radius, default `50`.
- **`x2`, `y2`**: Line/arrow endpoint, default `100`.
- **`points`**: For `path`, 2–2000 `{ "x": number, "y": number }` points.
- **`text`**: Required for `text` and `callout`, 1–240 characters. Rendered literally, wrapped in a high-contrast label.
- **`selector`**: Required for `callout`, optional for `rect`. A nonblank CSS selector of at most 1000 characters matching exactly one element in the current document. Anchored rectangles derive their bounds from the element instead of coordinate arguments.
- **`placement`**: Callout label preference: `auto` (default), `top`, `bottom`, `left`, or `right`. Auto prefers above when there is room, otherwise below. Labels are clamped to the viewport.

All numeric coordinates must be finite and within ±100000; dimensions and radius must also be positive and at most 100000. IDs, required text, and selectors must not be blank. String limits use JavaScript string length (UTF-16 code units). Both tools accept object inputs only (`clear_drawing` also permits omitted arguments). Unknown fields are ignored; `points` is retained only for paths and `text` only for text/callout shapes. Unused payloads are never stored or included in the canvas text alternative.

Success returns `{ "status": "drawn", "id": "…", "shape": "…", "viewport": { "width": 800, "height": 600 } }`. Viewport sizes and coordinates are CSS pixels, independent of display pixel density. Drawing is scheduled for the next animation frame. Invalid inputs return `{ "status": "error", "message": "…" }` without replacing an existing annotation. There is a limit of 100 annotations per page.

### `clear_drawing`

Optional **`id`** clears one annotation; omit it to clear all. Returns `{ "status": "cleared", "removed": 1 }`. A missing ID removes zero annotations.

## Behavior and limitations

- Annotations are held in memory and redrawn after resizing. Reloading or navigating to another document clears them.
- Anchors are resolved each animation frame while any anchored annotations exist. This follows nested scrolling, animations, layout shifts, and SPA element replacement. The canvas is only redrawn when geometry, annotations, or viewport settings change.
- A missing, ambiguous, hidden, or offscreen target temporarily hides its annotation. It reappears when the selector resolves to a visible unique target again. The extension does not scroll the page automatically.
- Selectors do not cross shadow roots or iframe boundaries. A selector reused for a different element will follow that new element; choose stable, specific selectors.
- Freehand and coordinate-based shapes stay fixed to the viewport. Callouts can overlap each other; placement is a preference, not collision avoidance.
- The overlay does not sit above browser top-layer content such as modal dialogs or fullscreen content. Extremely small viewports may clip labels.
- The canvas has a text alternative containing visible labels. It does not move focus or announce each update as a live region.
- Main-world injection shares the page's WebMCP context. Page scripts can access or interfere with the overlay; it is not a trusted browser UI surface.
- No background service, network requests, storage permissions, or external dependencies are used.

## Development checks

```sh
node --check draw-overlay.js
node --test tests/overlay.test.cjs
```

The tests execute the actual content script in a simulated DOM/canvas environment. They cover registration rollback, early injection, input validation, anchored movement/replacement, redraw after resize, high-DPI scaling, IDs, selective clearing, Escape, and resource limits. The Node suite cannot prove native WebMCP behavior; discovery, execution, rendering, and dismissal were additionally smoke-tested in the Chrome setup above.

Standards audit: the color limit of 256 characters tightens the previous unbounded color input. Non-object clear requests now return errors instead of clearing annotations. See [the contract change record](docs/wiki/02-Tool-Contract.md#standards-audit-contract-changes).

## License

[MIT](LICENSE), copyright 2026 Ismael Alex Otero. The demo shows third-party
Wikipedia content, which is not relicensed under this repository's MIT license;
see the [demo source attribution](docs/wiki/04-Demo-and-Setup.md#source).
