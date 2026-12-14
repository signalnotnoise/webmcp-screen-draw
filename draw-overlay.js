(() => {
  function initialize() {
    let canvas;
    let lifetime;
    try {
      const modelContext = document.modelContext;
      if (typeof modelContext?.registerTool !== 'function' || window.__webmcpDrawOverlay) return;
      if (!document.documentElement) {
        document.addEventListener('DOMContentLoaded', initialize, { once: true });
        return;
      }

      canvas = document.createElement('canvas');
      canvas.id = 'webmcp-draw-overlay';
      canvas.setAttribute('role', 'img');
      canvas.setAttribute('aria-label', 'Page annotations. Press Escape to dismiss.');
      canvas.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;width:100vw!important;height:100vh!important;pointer-events:none!important;z-index:2147483647!important;';
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas 2D context unavailable');
      const annotations = new Map();
      lifetime = new AbortController();
      let nextId = 1;
      let frame = 0;
      let previousScene = '';
      const shapes = ['rect', 'circle', 'line', 'path', 'arrow', 'text', 'callout'];
      const viewport = () => ({ width: window.innerWidth, height: window.innerHeight });
      const clamp = (value, low, high) => Math.max(low, Math.min(value, Math.max(low, high)));

      function targetFor(selector) {
        const targets = document.querySelectorAll(selector);
        if (targets.length !== 1 || targets[0] === canvas) {
          throw new Error('selector must match exactly one page element');
        }
        return targets[0];
      }

      function normalize(input) {
        if (!input || typeof input !== 'object' || Array.isArray(input) || !shapes.includes(input.shape)) throw new Error('Unknown shape');
        // Retain only known fields: unrelated payloads must never enter the render signature.
        const fields = ['shape', 'id', 'color', 'lineWidth', 'x', 'y', 'width', 'height', 'radius', 'x2', 'y2', 'placement', 'selector'];
        if (input.shape === 'path') fields.push('points');
        if (input.shape === 'text' || input.shape === 'callout') fields.push('text');
        const supplied = Object.fromEntries(fields.filter(key => Object.hasOwn(input, key)).map(key => [key, input[key]]));
        const a = { color: '#ff3b30', lineWidth: 3, x: 0, y: 0, width: 100, height: 100,
          radius: 50, x2: 100, y2: 100, points: [], placement: 'auto', ...supplied };
        for (const key of ['x', 'y', 'x2', 'y2', 'width', 'height', 'radius', 'lineWidth']) {
          if (!Number.isFinite(a[key]) || Math.abs(a[key]) > 100000) throw new Error(`${key} must be a finite number within ±100000`);
        }
        if (a.width <= 0 || a.height <= 0 || a.radius <= 0 || a.lineWidth < 1 || a.lineWidth > 50) throw new Error('Dimensions must be positive; lineWidth must be 1–50');
        if (typeof a.color !== 'string' || a.color.length > 256 || !CSS.supports('color', a.color)) throw new Error('Invalid CSS color');
        if (a.id !== undefined && (typeof a.id !== 'string' || !a.id.trim() || a.id.length > 128)) throw new Error('id must contain 1–128 characters');
        if (!['auto', 'top', 'bottom', 'left', 'right'].includes(a.placement)) throw new Error('Invalid placement');
        if (a.shape === 'text' || a.shape === 'callout') {
          if (typeof a.text !== 'string' || !a.text.trim() || a.text.length > 240) throw new Error('text must contain 1–240 characters');
        }
        if (a.shape === 'path') {
          if (!Array.isArray(a.points) || a.points.length < 2 || a.points.length > 2000 ||
            a.points.some(p => !p || !Number.isFinite(p.x) || !Number.isFinite(p.y) || Math.abs(p.x) > 100000 || Math.abs(p.y) > 100000)) throw new Error('path requires 2–2000 finite coordinate pairs within ±100000');
          a.points = a.points.map(p => ({ x: p.x, y: p.y }));
        }
        if (a.shape === 'callout' && !a.selector) throw new Error('callout requires a selector');
        if (a.selector !== undefined) {
          if (typeof a.selector !== 'string' || !a.selector.trim() || a.selector.length > 1000) throw new Error('Invalid selector');
          if (!['rect', 'callout'].includes(a.shape)) throw new Error('selector is supported for rect and callout');
          targetFor(a.selector);
        }
        return a;
      }

      // Read geometry before drawing; selector lookup also handles SPA element replacement.
      function scene() {
        return [...annotations.values()].map(a => {
          if (!a.selector) return { a };
          try {
            const element = targetFor(a.selector);
            const box = element.getBoundingClientRect();
            const style = getComputedStyle(element);
            if (!element.getClientRects().length || style.visibility === 'hidden' || style.opacity === '0' ||
                box.width <= 0 || box.height <= 0 || box.bottom <= 0 || box.right <= 0 || box.top >= window.innerHeight || box.left >= window.innerWidth) return { a, hidden: true };
            return { a, box: { x: box.x - 4, y: box.y - 4, width: box.width + 8, height: box.height + 8 } };
          } catch { return { a, hidden: true }; }
        });
      }

      function arrow(x, y, x2, y2) {
        const angle = Math.atan2(y2 - y, x2 - x);
        const head = Math.min(12, Math.hypot(x2 - x, y2 - y) / 2);
        ctx.beginPath();
        ctx.moveTo(x, y); ctx.lineTo(x2, y2);
        ctx.moveTo(x2 - head * Math.cos(angle - Math.PI / 6), y2 - head * Math.sin(angle - Math.PI / 6));
        ctx.lineTo(x2, y2);
        ctx.lineTo(x2 - head * Math.cos(angle + Math.PI / 6), y2 - head * Math.sin(angle + Math.PI / 6));
        ctx.stroke();
      }

      function label(text, x, y, color, target, placement) {
        ctx.font = '600 14px system-ui, sans-serif';
        const maxWidth = Math.max(20, Math.min(280, window.innerWidth - 40));
        const lines = [];
        let line = '';
        for (const character of text) {
          if (character === '\n' || ctx.measureText(line + character).width > maxWidth) {
            lines.push(line); line = character === '\n' ? '' : character;
          } else line += character;
        }
        lines.push(line);
        const width = Math.min(maxWidth, Math.max(...lines.map(value => ctx.measureText(value).width))) + 20;
        const height = lines.length * 20 + 16;
        if (target) {
          const t = target;
          const side = placement === 'auto' ? (t.y >= height + 32 ? 'top' : 'bottom') : placement;
          x = t.x + (t.width - width) / 2;
          y = side === 'top' ? t.y - height - 28 : t.y + t.height + 28;
          if (side === 'left' || side === 'right') {
            x = side === 'left' ? t.x - width - 28 : t.x + t.width + 28;
            y = t.y + (t.height - height) / 2;
          }
        }
        x = clamp(x, 8, window.innerWidth - width - 8);
        y = clamp(y, 8, window.innerHeight - height - 8);
        if (target) {
          const cx = x + width / 2, cy = y + height / 2;
          arrow(cx, cy, clamp(cx, target.x, target.x + target.width), clamp(cy, target.y, target.y + target.height));
        }
        ctx.fillStyle = '#111827';
        ctx.fillRect(x, y, width, height);
        ctx.strokeStyle = color;
        ctx.strokeRect(x, y, width, height);
        ctx.fillStyle = '#ffffff';
        ctx.textBaseline = 'top';
        lines.forEach((value, i) => ctx.fillText(value, x + 10, y + 8 + i * 20));
      }

      function render() {
        frame = 0;
        const items = scene();
        const { width, height } = viewport();
        const dpr = window.devicePixelRatio || 1;
        const signature = JSON.stringify([width, height, dpr, items]);
        if (signature !== previousScene) {
          previousScene = signature;
          canvas.width = Math.round(width * dpr);
          canvas.height = Math.round(height * dpr);
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.lineCap = 'round'; ctx.lineJoin = 'round';
          for (const { a, box, hidden } of items) {
            if (hidden) continue;
            ctx.strokeStyle = a.color; ctx.lineWidth = a.lineWidth;
            ctx.beginPath();
            if (a.shape === 'rect' || a.shape === 'callout') {
              const b = box || a;
              ctx.strokeRect(b.x, b.y, b.width, b.height);
              if (a.shape === 'callout') label(a.text, 0, 0, a.color, box, a.placement);
            } else if (a.shape === 'circle') {
              ctx.arc(a.x, a.y, a.radius, 0, Math.PI * 2); ctx.stroke();
            } else if (a.shape === 'arrow') arrow(a.x, a.y, a.x2, a.y2);
            else if (a.shape === 'text') label(a.text, a.x, a.y, a.color);
            else {
              const points = a.shape === 'line' ? [{ x: a.x, y: a.y }, { x: a.x2, y: a.y2 }] : a.points;
              ctx.moveTo(points[0].x, points[0].y);
              for (const point of points.slice(1)) ctx.lineTo(point.x, point.y);
              ctx.stroke();
            }
          }
          canvas.setAttribute('aria-label', items.filter(item => !item.hidden).map(({ a }) => a.text || `${a.shape} annotation`).join('. ') || 'No page annotations');
        }
        if (items.some(({ a }) => a.selector)) schedule();
      }
      function schedule() { if (!frame) frame = requestAnimationFrame(render); }
      function clear(id) {
        const removed = id === undefined ? annotations.size : Number(annotations.has(id));
        if (id === undefined) annotations.clear(); else annotations.delete(id);
        if (frame) cancelAnimationFrame(frame);
        frame = 0;
        render();
        return { status: 'cleared', removed };
      }

      const number = { type: 'number', minimum: -100000, maximum: 100000 };
      const dimension = { type: 'number', exclusiveMinimum: 0, maximum: 100000 };
      const tools = [{
        name: 'draw_shape', title: 'Draw on Screen',
        description: 'Draw a viewport shape or an element-anchored callout. For callout, supply a unique CSS selector and text; rect also accepts selector. Anchors follow scrolling and layout changes. Supply an existing id to replace an annotation. Escape dismisses all annotations.',
        inputSchema: { type: 'object', required: ['shape'], properties: {
          shape: { type: 'string', enum: shapes }, id: { type: 'string', minLength: 1, maxLength: 128 },
          selector: { type: 'string', minLength: 1, maxLength: 1000 }, text: { type: 'string', minLength: 1, maxLength: 240 },
          placement: { type: 'string', enum: ['auto', 'top', 'bottom', 'left', 'right'], default: 'auto' },
          color: { type: 'string', maxLength: 256, default: '#ff3b30' }, lineWidth: { type: 'number', minimum: 1, maximum: 50, default: 3 },
          x: number, y: number, x2: number, y2: number, width: dimension, height: dimension, radius: dimension,
          points: { type: 'array', minItems: 2, maxItems: 2000, items: { type: 'object', required: ['x', 'y'], properties: { x: number, y: number } } }
        } },
        execute: async input => {
          try {
            const a = normalize(input);
            if (!a.id) { do { a.id = `annotation-${nextId++}`; } while (annotations.has(a.id)); }
            if (!annotations.has(a.id) && annotations.size >= 100) throw new Error('Maximum 100 annotations; clear some before adding more');
            annotations.set(a.id, a);
            schedule();
            return { status: 'drawn', id: a.id, shape: a.shape, viewport: viewport() };
          } catch (error) { return { status: 'error', message: error.message }; }
        }
      }, {
        name: 'clear_drawing', title: 'Clear Screen Drawing',
        description: 'Clear all annotations, or only the annotation with the supplied id.',
        inputSchema: { type: 'object', properties: { id: { type: 'string', minLength: 1, maxLength: 128 } } },
        execute: async (input = {}) => {
          if (!input || typeof input !== 'object' || Array.isArray(input)) return { status: 'error', message: 'input must be an object' };
          if (input.id !== undefined && (typeof input.id !== 'string' || !input.id.trim() || input.id.length > 128)) return { status: 'error', message: 'id must contain 1–128 characters' };
          try { return clear(input.id); }
          catch (error) { return { status: 'error', message: error.message }; }
        }
      }];

      document.documentElement.appendChild(canvas);
      for (const tool of tools) modelContext.registerTool({ ...tool, annotations: { readOnlyHint: false, consequentialHint: false } }, { signal: lifetime.signal });
      window.addEventListener('resize', schedule, { signal: lifetime.signal });
      window.addEventListener('keydown', event => {
        if (event.key === 'Escape' && !event.isComposing) clear();
      }, { capture: true, signal: lifetime.signal });
      window.__webmcpDrawOverlay = true;
    } catch (error) {
      lifetime?.abort();
      canvas?.remove();
      console.warn('WebMCP Screen Draw could not initialize:', error);
    }
  }
  initialize();
})();
