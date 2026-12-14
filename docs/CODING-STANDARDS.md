# Coding standards — WebMCP Screen Draw

Mandatory standards for this repository. Adapted from the standard
pattern across Alex's repos to what this codebase actually is: one
dependency-free JavaScript content script, its extension manifest, and a
Node test suite. The router is [../AGENTS.md](../AGENTS.md); the tool
contract these standards protect is
[wiki/02-Tool-Contract.md](wiki/02-Tool-Contract.md).

## Philosophy

The script runs at `document_start`, in the MAIN world, on every page the
user visits. It is a guest in someone else's document, with no build step
and no dependencies to hide behind. Correct behavior is: validate
everything, draw only what changed, fail without leaving a trace, and
never interfere with the page.

## 1. Simplicity and maintainability

- One content script, one IIFE. No modules, no imports, no bundler, no
  transpilation: the file that ships is the file in the repo.
- Zero third-party dependencies, at runtime and in tests. Tests use only
  Node built-ins (`node:test`, `node:vm`, `node:assert`).
- Plain modern JavaScript as the current file uses it (optional chaining,
  spread, `Map`, `AbortController`). No language features a current
  Chrome cannot run directly.
- Prefer a small function with a name that says what it does
  (`targetFor`, `normalize`, `scene`, `render`) over inline cleverness.

## 2. File and type organization

- `draw-overlay.js` is organized as: initialization guard and readiness,
  canvas mount, input normalization/validation, geometry (`scene`),
  rendering, tool definitions, registration with rollback.
- `manifest.json` is the only wiring: MV3, one content script,
  `<all_urls>`, `document_start`, MAIN world. Changing `run_at`, `world`,
  or `matches` is a behavior change — it updates the wiki in the same
  commit.
- Internal state lives in the IIFE closure (`annotations` Map, frame
  handle, scene signature). The only intentional global is
  `window.__webmcpDrawOverlay`, set **after** successful initialization.

## 3. Documentation

- Comments explain constraints and non-obvious choices (for example why
  geometry is read before drawing), not what the next line does.
- The README is the user-facing contract: tool fields, bounds, results,
  behavior, limitations. If behavior changes and the README disagrees,
  the change is not done.
- Follow the zero-drift rule in [../AGENTS.md](../AGENTS.md).

## 4. Understand before modifying

- Read the whole script before changing any part of it; the single-file architecture
  makes a complete reading practical. The render loop, the
  anchor tracking, and the registration rollback interact.
- Check the tests that cover the behavior you are touching, and extend
  them in the same change when behavior moves.

## 5. Testing and verification

- Every change runs, before it is called done:

  ```bash
  node --check draw-overlay.js
  node --test tests/overlay.test.cjs
  ```

- Tests are deterministic and behavior-level: they execute the real
  script in the `node:vm` simulated DOM/canvas harness and assert on
  tool results, canvas calls, and attributes — never on implementation
  details that a refactor should be free to change.
- New behavior lands with a test that fails without it. Resource limits
  and validation bounds are tested at the boundary (the 100-annotation
  cap and ID replacement at the cap are the model).
- Known gap, stated plainly: the suite cannot prove native WebMCP
  discovery or visual rendering. Those need a manual smoke test in a
  compatible browser; do not claim them from Node output.

## 6. Debugging

- Initialization failures surface once, via `console.warn`, after a full
  rollback (abort signal fired, canvas removed). Never throw out of the
  content script into the page.
- Tool execution errors are values — `{ status: 'error', message }` —
  returned to the calling agent, not exceptions across the tool boundary.

## 7. Security and reliability

- All tool input is untrusted. `normalize()` validates before anything is
  stored or drawn: known shapes only; finite coordinates within ±100000;
  positive dimensions; `lineWidth` 1–50; color strings at most 256 characters via `CSS.supports`; IDs
  1–128 characters; text 1–240 characters; paths 2–2000 finite points;
  selectors 1–1000 characters, matching **exactly one** page element,
  and only for `rect` and `callout`.
- Retain only recognized fields. Ignore unknown fields and shape-irrelevant
  `text`/`points` rather than storing unbounded payloads in scene signatures.
  Reject non-object tool inputs, including arrays.
- Bounds are part of the contract: at most 100 annotations per page.
  Raising a bound is a contract change (wiki + README in the same
  commit), not a quiet edit.
- Agent-supplied text is rendered literally (`fillText`), never parsed,
  never inserted as HTML. The canvas `aria-label` is the text
  alternative; keep it in sync with what is visibly drawn.
- The overlay never consumes page input: `pointer-events: none`, and the
  Escape handler clears without `preventDefault` or stopping propagation.
- Coordinates are CSS pixels everywhere in the contract. Device pixel
  ratio is applied only at render time (`setTransform`), so stored
  geometry is resolution-independent.
- Redraw only when the scene signature changes; geometry tracking for
  anchored annotations runs per animation frame while anchors exist —
  that cost is a known, documented tradeoff (README, limitations), and
  reducing it must not break anchor tracking for SPA replacement.

## 8. Required workflow

- **Implement -> Test -> Document**, per the zero-drift rule.
- Changes land as pull requests; reviewed-and-approved PRs merge. No
  force-pushes.
- Commits carry Alex's identity as author and committer, with the
  `Co-authored-by` trailer (see the repo's other docs commits).

## Definition of done

A change is done when: the new behavior works, `node --check` and the
full Node suite pass with the new tests included, the README / wiki /
file-structure / knowledge-graph updates are in the same change, and
anything the change could not verify (browser smoke test) is named
instead of implied.
