# 03 — Testing

## The checks

```bash
node --check draw-overlay.js
node --test tests/overlay.test.cjs
```

There is no CI workflow in this repo; these two commands, run locally,
are the verification of record. Current state: **15 tests, all passing**
(verified 2026-12-14, Node v26.15.0). No done claim without this output.

## The harness

`tests/overlay.test.cjs` executes the real `draw-overlay.js` in a
`node:vm` context against a simulated page:

- A fake `document` with a controllable `documentElement` (present,
  absent-then-arriving), `createElement` returning one instrumented
  canvas, and a `querySelectorAll` backed by a test-controlled target
  list (one element, none, or several — the missing and ambiguous cases).
- A recording 2D context (a `Proxy`): every canvas call is captured, and
  `measureText` returns deterministic widths, so label layout is
  assertable without a browser.
- A fake `document.modelContext` whose `registerTool` can be made to
  fail on a chosen tool, and which honors the registration
  `AbortSignal` the way the rollback design assumes.
- A manual animation-frame queue: tests advance frames explicitly
  (`tick()`), so render scheduling is deterministic.

Tests assert on behavior — tool results, canvas calls, canvas
attributes, frame-queue state — not on the script's internals.

## What the tests prove

1. Legacy shapes (rect/circle/line/path) persist across resize and
   render in CSS pixels at devicePixelRatio 2.
2. Callouts track a moving target, follow SPA element replacement, and
   hide (with an emptied `aria-label`) when the target goes missing.
3. IDs replace annotations; `clear_drawing` removes selectively and
   reports counts; Escape clears everything without consuming the event
   (the test's `preventDefault` throws if called).
4. A battery of invalid inputs returns errors and preserves existing
   annotations — including a failed replacement keeping the original.
5. Text renders literally (markup is drawn, not interpreted) and label
   boxes stay inside the viewport at an edge position.
6. Registration failure rolls back fully (no tools, no mounted canvas,
   no injected flag) and a retry succeeds; duplicate injection is inert.
7. At `document_start` with no document root, initialization waits for
   `DOMContentLoaded`; with no WebMCP at all, nothing mounts.
8. The 100-annotation cap rejects new IDs, still allows replacing an
   existing ID, and `clear_drawing` reports all 100 removed.

9. Non-object clear requests return errors without clearing existing state.
10. Unknown and irrelevant cyclic payloads cannot break rendering or leak
    into the canvas text alternative.
11. Numeric, ID, text, selector, color, path, and line-width boundaries
    accept exact limits and reject out-of-range values.
12. Canvas context and listener failures warn once and leave no
    registered tools, canvas, or listeners.
13. Unchanged anchored scenes do not redraw; selective removal of the last
    anchor stops the tracking loop even with a fixed annotation remaining.
14. Callout placement (including left/right) and edge clamping stay within
    a normal viewport.
15. A DPR change during anchor tracking updates the backing store without
    changing CSS-pixel geometry.

The event-listener mock honors AbortSignal cleanup. The color mock is
only a deterministic validation stub; it cannot prove real CSS parsing.

## Known gaps

Stated so nobody has to discover them:

- **Browser coverage is environment-specific.** Native discovery, execution,
  rendering, and signal-based unregistering were smoke-tested in Chrome
  159.0.8154.58 (see below). Other browser builds and agent integrations remain
  unverified. Full initialization failure injection is still a harness test.
- **DPR changes without a render trigger.** Anchors poll every frame; fixed
  shapes update DPR on the next resize/draw/clear. Moving between displays
  without a resize event is not independently observed.
- **Browser-only visibility and layout.** Ancestor opacity, clipping,
  shadow DOM, top-layer content, real font metrics, and CSS interference
  are not faithfully modeled by the harness.

New behavior lands with a test that fails without it; closing a gap
means adding the test and updating this page in the same change.

## Native browser smoke check

The current 23-second recording uses the installed unpacked extension in the
maintainer's Chrome 159.0.8154.58 on Linux, with WebMCP testing enabled. Codex
used Chrome DevTools MCP/CLI 1.16.0 to discover and execute native tools.
Three tour chapters, image highlighting, scroll tracking, ID replacement,
selective clear, Escape, invalid-selector preservation, and native
AbortSignal unregistering were checked. No shim or source injection was used.
Exact setup and observed results: [04-Demo-and-Setup.md](04-Demo-and-Setup.md).

The earlier preview-browser clip used a shim and has been replaced; that
experiment did not test the user's installed Chrome.
