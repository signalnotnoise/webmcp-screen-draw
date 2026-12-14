# 01 — Architecture

How the extension gets onto the page, holds annotation state, and draws.
The contract the architecture serves is [02-Tool-Contract.md](02-Tool-Contract.md);
verification is [03-Testing.md](03-Testing.md).

## Shape

There are exactly two runtime pieces:

- `manifest.json` — MV3 wiring: one content script, `matches: <all_urls>`,
  `run_at: document_start`, `world: MAIN`. MAIN world is required: the
  tools register on the page's own `document.modelContext`.
- `draw-overlay.js` — everything else, in one IIFE: canvas mount, the
  annotation store, validation, geometry, rendering, and the two WebMCP
  tool definitions.

No background service worker, no storage, no network. All state lives in
the script's closure and dies with the document.

## Injection lifecycle

1. The script runs at `document_start`. If `document.modelContext` is
   absent, or `registerTool` is missing, or the script already
   initialized (`window.__webmcpDrawOverlay`), it returns silently —
   unsupported pages get no overlay and no errors.
2. At `document_start` the document root may not exist yet; if
   `document.documentElement` is missing, initialization defers to
   `DOMContentLoaded` (once) instead of failing.
3. Initialization creates the canvas, the annotation `Map`, and an
   `AbortController` whose signal scopes tool registrations and window event
   listeners. The earlier readiness listener is one-shot.
4. Registration is all-or-nothing: if canvas setup, mounting, tool registration, or window
   listener setup throws, the script aborts the controller if created (which
   unregisters any tool already registered), removes the canvas, logs one
   `console.warn`, and leaves `__webmcpDrawOverlay` unset — so a later
   injection can retry cleanly. Only on full success is the flag set.

## The canvas

One fixed, full-viewport canvas: `position: fixed; inset: 0`,
`pointer-events: none` (click-through — the overlay can never block the
page), maximum z-index, and inline important styles to resist ordinary page styles.
MAIN-world page scripts can still modify the canvas or its styles. It carries `role="img"` and an `aria-label`
that is rewritten on each redraw to name the visible annotations — the
canvas's text alternative, since canvas pixels are opaque to assistive
technology.

## Retained annotation model

Drawing is retained, not immediate. `draw_shape` validates its input
(`normalize()`), then stores an annotation object in the `Map` keyed by
ID — generated (`annotation-N`) or agent-supplied; supplying an existing
ID replaces that annotation completely. `clear_drawing` removes one ID
or all of them and reports how many were removed. `draw_shape` schedules a frame; clearing redraws immediately.
Normalization copies only known fields, retaining `text` for text/callouts
and `points` for paths. Unused payloads cannot enter the render signature
or accessible description.

## Rendering

- `schedule()` batches work through `requestAnimationFrame`: any number
  of tool calls within a frame produce one render.
- `scene()` resolves geometry fresh each render. For anchored
  annotations it re-runs the selector, so an SPA replacing the target
  element moves the annotation to the replacement; a target that is
  missing, ambiguous (not exactly one match), hidden
  (`visibility: hidden`, `opacity: 0`, no client rects), zero-sized, or
  offscreen marks the annotation hidden for that frame instead of
  drawing it wrong.
- `render()` serializes the scene (viewport, DPR, resolved items) into a
  signature and redraws only when it changes. Redrawing resets the
  canvas backing store to `viewport × devicePixelRatio` and applies
  `setTransform(dpr, …)`, so all stored coordinates stay in CSS pixels
  regardless of display density.
- While any anchored annotation exists, `render()` re-schedules itself
  every frame: anchor tracking is a standing per-frame poll
  (selector lookup + computed style + bounding rect per anchor, plus the
  signature build). That is the deliberate cost of following nested
  scrolling, animations, and layout shifts with no page cooperation —
  recorded here and in the README's limitations so it is a decision, not
  a surprise.

## Labels and callouts

Text is drawn on the canvas, never as DOM: a character-wrapping `label()`
helper measures with `measureText`, breaks lines at a bounded width,
clamps the box inside the viewport with an 8px margin, and fills a
high-contrast dark box with a colored border. A callout additionally
draws its target's outline (padded 4px) and an arrow from the label to
the nearest point on the target box. `placement` is a preference
(`auto` prefers above, then below); there is no collision avoidance
between callouts.

## Dismissal

A capture-phase `keydown` listener clears all annotations on Escape —
without `preventDefault` or stopping propagation, so the page's own
Escape behavior is untouched.
