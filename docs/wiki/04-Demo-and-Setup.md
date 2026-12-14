# 04 — Demo and tested setup

## Clip

[callout-tour.mp4](../media/callout-tour.mp4) is an 18.33-second H.264 MP4,
1280×800 at 30 fps, about 2 MB. It shows the actual repository overlay script
on a live Wikipedia article. Three callouts appear in sequence, followed by
scrolling to show target tracking. The visible badge says
“Rendering demo · WebMCP shim”. The idle opening was trimmed; the footage
was scaled and encoded for sharing. No callouts were composited into the video.

## Actual environment

- Browser: T3 Code's preview browser, user agent reporting
  Chrome/158.0.0.0, Linux x86_64.
- Agent: Codex (gpt-6-astra) in T3 Code, operating preview evaluation and
  recording tools.
- Setup: manually evaluated the unmodified `draw-overlay.js` source on the
  article after creating a temporary in-page registration shim. The shim
  captured the two registered tool callbacks; the agent invoked `draw_shape`
  through those captured callbacks. This is not native agent tool discovery.
- Flags: no flags enabled or changed for this recording.
- Native API check before the shim: both `document.modelContext` and
  `navigator.modelContext` were `undefined`.
- Maintainer-reported environment: Chrome. Version, agent integration,
  and flags remain unverified; no supported native combination is claimed.

The shim exists only in the temporary demo page, not in the extension. It
models registration and abort cleanup for the recording. It is not a production
fallback and proves neither native WebMCP compatibility nor extension loading.
The extension still requires the native API documented in the README.

## Tour sequence

1. Anchor a blue callout to `#firstHeading`: “1. Start with the big picture”.
2. Anchor a purple callout to the first infobox image: “2. Inspect the telescope”.
   A temporary ID was assigned to that image to provide a unique selector.
3. Anchor a green callout to `#Features`: “3. Explore how it works”.
4. Scroll down to Features and move the viewport to show the anchor following.

Wikipedia's fundraising banner was dismissed before recording. The page
content was not rewritten. Frames from the recording were inspected; all
three labels appear, and the final label remains visible while scrolling.
After recording, Escape was dispatched and the canvas text alternative became
“No page annotations”. This is a rendering smoke check with a shim, not a
complete native integration test.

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
