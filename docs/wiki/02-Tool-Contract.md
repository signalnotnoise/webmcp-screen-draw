# 02 — The tool contract

The two WebMCP tools are this repo's public API. Agents consume them
through `document.modelContext`; their names, fields, bounds, and result
shapes are commitments. The user-facing reference is the
[README](../../README.md); this page records the contract precisely
enough to judge whether a change breaks it.

## `draw_shape`

Adds an annotation, or completely replaces the annotation with the same
`id`. Returns `{ status: 'drawn', id, shape, viewport }` where `viewport`
is `{ width, height }` in CSS pixels.

| Field | Rule |
|---|---|
| `shape` | Required. One of `rect`, `circle`, `line`, `path`, `arrow`, `text`, `callout`. |
| `id` | Optional; 1–128 characters. Generated when omitted. An existing ID replaces, never merges. |
| `color` | CSS color string of at most 256 characters accepted by `CSS.supports('color', …)`; default `#ff3b30`. |
| `lineWidth` | 1–50; default 3. |
| `x`, `y`, `x2`, `y2`, `width`, `height`, `radius` | Finite numbers within ±100000. Defaults: origin 0,0; endpoint 100,100; size 100×100; radius 50. `width`, `height`, `radius` must be positive. |
| `points` | `path` only: 2–2000 points, each a finite `{x, y}` pair within ±100000. |
| `text` | Required for `text` and `callout`: 1–240 characters. Rendered literally. |
| `selector` | Required for `callout`, optional for `rect`, rejected for other shapes. 1–1000 characters; must match **exactly one** element in the current document at draw time. |
| `placement` | `auto`, `top`, `bottom`, `left`, `right`; default `auto`. A preference — labels are clamped where space permits. |

Inputs must be objects, not arrays or primitive values. `clear_drawing` also
accepts omitted arguments as `{}`. IDs, required text, and selectors cannot
be whitespace-only. Length limits count UTF-16 code units. Unknown fields
are ignored, and unused `points`/`text` are not retained.

At most **100 annotations** may exist per page; adding a 101st distinct
ID is an error, while replacing an existing ID at the cap is allowed.

An anchored `rect` ignores its coordinate fields and derives its bounds
from the element (padded 4px). An anchored annotation whose target later
becomes missing, ambiguous, hidden, or offscreen is hidden, not deleted,
and reappears when the selector resolves visibly again.

## `clear_drawing`

With no `id`: removes every annotation. With an `id` (1–128 characters):
removes that one annotation. Returns `{ status: 'cleared', removed }`
with the actual count — clearing a missing ID succeeds with
`removed: 0`.

## Errors are values

Tool execution never throws across the boundary. Invalid input returns
`{ status: 'error', message }` and leaves existing annotations untouched
— in particular, a failed replacement does not delete the annotation it
meant to replace. Validation failures include: unknown shape, non-finite
or out-of-range numbers, non-positive dimensions, unsupported color,
malformed ID/text/selector, a selector that matches zero or several
elements at draw time, a `path` outside 2–2000 valid points, and the
100-annotation cap.

## What counts as breaking

- Renaming a tool or field, removing a shape, or changing a result shape.
- Tightening or loosening any bound above (they are how agents budget
  their calls).
- Changing ID semantics (generation, replacement, clear counts).
- Changing the error model (throwing instead of returning, or mutating
  state on a failed call).
- Selector semantics: exactly-one at draw time, hide-don't-delete at
  render time.

A breaking change updates this page, the README, and the tests in the
same commit (zero-drift rule, [../../AGENTS.md](../../AGENTS.md)).

## Standards audit contract changes

The engineering audit tightens color input to **256 characters maximum**;
previously the color string had no length bound. Non-object clear requests
now return an error instead of treating them as an empty request and
clearing everything. Unknown fields and shape-irrelevant text/points are
ignored rather than stored; irrelevant text no longer appears in the
canvas text alternative. These changes are documented with the runtime,
schema, README, and regression tests in the same change.

Numeric and selector schema bounds now reflect existing runtime limits;
those limits themselves have not changed. Labels are clamped as far as
available space permits; very small viewports or tall labels may clip.
