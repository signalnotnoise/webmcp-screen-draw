# WebMCP Screen Draw

A lightweight Manifest V3 Chrome extension that injects a non-blocking, full-screen `<canvas>` overlay into webpages and exposes [WebMCP](https://webmachinelearning.github.io/webmcp/) tools on `document.modelContext` so AI agents can annotate and draw directly over the screen.

## Installation

1. Clone or download this repository.
2. Open `chrome://extensions` in Chrome and enable **Developer mode** (top right).
3. Click **Load unpacked** and select the `webmcp-screen-draw` folder.
4. Refresh any open tab to register the tools.

## Registered WebMCP Tools

### `draw_shape`
Draws vector shapes onto the viewport overlay using pixel coordinates and returns the current viewport dimensions (`{ width, height }`).

- **`shape`** *(required)*: `"rect"`, `"circle"`, `"line"`, or `"path"`
- **`color`**: CSS color string (default: `"#ff3b30"`)
- **`lineWidth`**: Stroke width in pixels (default: `3`)
- **`x`, `y`**: Origin or center coordinates in pixels
- **`width`, `height`**: Dimensions for `"rect"`
- **`radius`**: Radius in pixels for `"circle"`
- **`x2`, `y2`**: End coordinates for `"line"`
- **`points`**: Array of `{ x, y }` coordinates for `"path"`

### `clear_drawing`
Clears all strokes from the screen overlay canvas.

## How It Works

- **Main World Injection:** Configured with `"world": "MAIN"` in `manifest.json` so `draw-overlay.js` shares the page's `document.modelContext` instance with browser and in-page agents.
- **Click-Through Overlay:** The `<canvas>` uses `pointer-events: none` and mounts on `document.documentElement` so normal page interaction and SPA hydration remain unaffected.
- **Permissions Policy:** Pages that disable WebMCP via the `Permissions-Policy` HTTP header will block `registerTool()` calls on that origin.
