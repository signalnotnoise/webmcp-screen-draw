# 04 — Native Chrome demo and tested setup

## Clip

[callout-tour.mp4](../media/callout-tour.mp4) is a 23.37-second H.264 MP4,
1280×800 at 30 fps, about 5 MB. It shows the unpacked extension running on
Wikipedia in the maintainer's actual Chrome. The agent uses native WebMCP
calls to introduce Webb, highlight its sunshield and optics, update a chapter
label by ID, and scroll while the callouts remain anchored.

No shim, source injection, or composited callouts were used. Chrome DevTools
recorded the page at its device pixel density; the result was scaled to
1280×800 and encoded for sharing. This replaces the earlier shim-only clip.

## Verified environment

- Browser: Google Chrome **159.0.8154.58**, installed at
  `/opt/google/chrome/chrome`, Linux x86_64, existing user profile.
- Agent: Codex (gpt-6-astra) in T3 Code.
- Connection: Chrome DevTools MCP/CLI **1.16.0**, `--autoConnect`.
- Browser setup: **WebMCP testing** enabled at
  `chrome://flags/#enable-webmcp-testing` (stored experiment
  `enable-webmcp-testing@1`); remote debugging enabled at
  `chrome://inspect/#remote-debugging` and Chrome's connection prompt allowed.
- Extension: existing unpacked WebMCP Screen Draw v1.0.0, reloaded through
  `reload_extension` before opening the test page. The discovered schema
  included callouts and the audited validation bounds.
- API observed: `document.modelContext` was an object;
  `navigator.modelContext` was undefined. No compatibility alias was installed.
- Recording viewport: 1280×800 CSS pixels. A larger initial viewport was
  resized after rendering the first callout, exercising retained rendering.

These results apply to this Chrome build and setup, not to every Chrome or
agent release. T3's separate preview browser previously lacked the API; that
was not evidence about the maintainer's installed Chrome.

## Reproduce the connection

1. Enable **WebMCP testing** at `chrome://flags/#enable-webmcp-testing` and
   relaunch Chrome if requested.
2. Load this repository unpacked in `chrome://extensions`, or reload its
   existing entry after source changes.
3. Open `chrome://inspect/#remote-debugging` and check **Allow remote debugging
   for this browser instance**. DevTools flags at `chrome://flags` are not
   this connection switch.
4. Configure Chrome DevTools MCP with `--autoConnect` and
   `--categoryExtensions`, then approve Chrome's incoming connection prompt.
   This attaches to the existing profile instead of launching a test browser.
5. Open a new test tab, call `list_webmcp_tools`, and execute `draw_shape`.

A CLI equivalent (installed outside this repository) is:

```sh
npx -y -p chrome-devtools-mcp@1.16.0 chrome-devtools start --autoConnect --categoryExtensions --no-usage-statistics --no-performance-crux
npx -y -p chrome-devtools-mcp@1.16.0 chrome-devtools new_page https://en.wikipedia.org/wiki/James_Webb_Space_Telescope
```

Use the returned page ID with `list_webmcp_tools` and `execute_webmcp_tool`;
the latter accepts `--input` containing a JSON string. The agent configuration
has also been saved through T3's MCP settings. No dependency was added to the
extension repository.

## Smoke-test evidence — December 14, 2026

- `list_extensions` found the existing enabled unpacked extension; reload
  succeeded. A new Wikipedia tab automatically mounted its canvas.
- `list_webmcp_tools` discovered `draw_shape` and `clear_drawing` with the
  current public schemas.
- Native `execute_webmcp_tool` calls returned `Completed` with `status: drawn`
  for the tour annotations. Frames were visually inspected: all three
  chapters, the image highlight, and scrolling are present.
- Updating the chapter label with the same ID replaced it in place.
- Replacing a valid callout using a missing selector returned
  `{status: "error", message: "selector must match exactly one page element"}`;
  the original callout remained in the canvas text alternative.
- Selectively clearing that callout returned `{status: "cleared", removed: 1}`.
- A real DevTools Escape keypress left the canvas text alternative at
  `No page annotations`; the sampled canvas pixel was transparent.
- Computed `pointer-events` was `none`.
- A temporary native probe registered with an AbortSignal appeared in
  `document.modelContext.getTools()`. After abort, it was absent. This confirms
  native signal-based unregistering; injected initialization failure scenarios
  remain covered by the Node harness rather than this browser smoke test.

## Tour sequence

1. `#firstHeading`: “1. Meet our infrared eye on the universe”. A second
   callout anchors to `.infobox img[src*=JWST_spacecraft_model_3]`:
   “A telescope that unfolded in space”.
2. `#Sunshield_protection`: “2. Block the heat. Reveal the infrared.”
3. `#Optics`: “3. Eighteen segments become one 6.5 m mirror”.

A viewport text annotation displays the current chapter and is replaced by ID.
The page content was not rewritten, and the extension source was not injected
through evaluation. Page evaluation only inspected state, scrolled the page,
and performed the temporary native AbortSignal probe.

## Source

Page: [James Webb Space Telescope — Wikipedia](https://en.wikipedia.org/wiki/James_Webb_Space_Telescope),
recorded December 14, 2026. Wikipedia page text and imagery remain third-party
content under their respective terms; this repository's MIT license applies
to its software and documentation, not to the depicted Wikipedia content.
The article links to its contributors, history, and image attribution.

## Repository listing

Description: “Let AI agents highlight, annotate, and guide users through live
webpages with element-anchored callouts via WebMCP.”

Topics: `webmcp`, `chrome-extension`, `ai-agents`, `annotations`,
`browser-automation`, `javascript`, `manifest-v3`.

The repository license is [MIT](../../LICENSE). No social post has been
published; the MP4 is the prepared post asset.
