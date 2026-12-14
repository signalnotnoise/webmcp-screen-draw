# 03 — Testing

## The checks

```bash
node --check draw-overlay.js
node --test tests/overlay.test.cjs
```

There is no CI workflow in this repo; these two commands, run locally,
are the verification of record. Current state: **8 tests, all passing**
(verified 2026-12-14, Node 24). No done claim without this output.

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

## What the 8 tests prove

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

## Known gaps

Stated so nobody has to discover them:

- **No browser proof.** Native WebMCP discovery (`registerTool` in a
  real browser), the AbortSignal unregister semantics the rollback
  relies on, and actual visual rendering are only verifiable by a manual
  smoke test in a WebMCP-compatible browser. The harness models them; it
  cannot prove them.
- **Placement coverage.** Left/right callout placement and callout-label
  clamping are untested; the clamping test covers the `text` shape only.
- **Tracking-loop shutdown.** Nothing asserts the per-frame loop stops
  when the last anchored annotation is selectively cleared (the Escape
  test clears everything at once).
- **DPR changes mid-session** (moving a window between displays) are
  handled by the scene signature but untested.

New behavior lands with a test that fails without it; closing a gap
above means adding the test, not deleting the paragraph — update this
page in the same commit when one closes.
