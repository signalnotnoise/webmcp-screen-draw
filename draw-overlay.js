(() => {
  // Bail out if WebMCP isn't available or already injected
  if (!("modelContext" in document) || window.__webmcpDrawOverlay) return;
  window.__webmcpDrawOverlay = true;

  // 1. Mount the transparent full-screen canvas
  const canvas = document.createElement("canvas");
  canvas.id = "webmcp-draw-overlay";
  Object.assign(canvas.style, {
    position: "fixed",
    inset: "0",
    width: "100vw",
    height: "100vh",
    pointerEvents: "none",
    zIndex: "2147483647" // Max 32-bit int to stay above site modals
  });

  const resize = () => {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  };
  resize();
  window.addEventListener("resize", resize);
  document.documentElement.appendChild(canvas);

  const ctx = canvas.getContext("2d");

  // 2. Register WebMCP tools
  document.modelContext.registerTool({
    name: "draw_shape",
    title: "Draw on Screen",
    description:
      "Draws a rect, circle, line, or freehand path on the screen overlay using viewport pixel coordinates.",
    inputSchema: {
      type: "object",
      properties: {
        shape: { type: "string", enum: ["rect", "circle", "line", "path"] },
        color: { type: "string", default: "#ff3b30" },
        lineWidth: { type: "number", minimum: 1, default: 3 },
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
        height: { type: "number" },
        radius: { type: "number" },
        x2: { type: "number" },
        y2: { type: "number" },
        points: {
          type: "array",
          items: {
            type: "object",
            properties: { x: { type: "number" }, y: { type: "number" } },
            required: ["x", "y"]
          }
        }
      },
      required: ["shape"]
    },
    annotations: {
      readOnlyHint: false,
      consequentialHint: false
    },
    execute: async ({
      shape,
      color = "#ff3b30",
      lineWidth = 3,
      x = 0,
      y = 0,
      width = 100,
      height = 100,
      radius = 50,
      x2 = 100,
      y2 = 100,
      points = []
    }) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = lineWidth;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.beginPath();

      if (shape === "rect") {
        ctx.strokeRect(x, y, width, height);
      } else if (shape === "circle") {
        ctx.arc(x, y, radius, 0, Math.PI * 2);
        ctx.stroke();
      } else if (shape === "line") {
        ctx.moveTo(x, y);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      } else if (shape === "path" && points.length > 1) {
        ctx.moveTo(points[0].x, points[0].y);
        for (let i = 1; i < points.length; i++) {
          ctx.lineTo(points[i].x, points[i].y);
        }
        ctx.stroke();
      }

      return {
        status: "drawn",
        shape,
        viewport: { width: canvas.width, height: canvas.height }
      };
    }
  });

  document.modelContext.registerTool({
    name: "clear_drawing",
    title: "Clear Screen Drawing",
    description: "Clears all drawings from the screen overlay.",
    annotations: {
      readOnlyHint: false,
      consequentialHint: false
    },
    execute: async () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return { status: "cleared" };
    }
  });
})();
