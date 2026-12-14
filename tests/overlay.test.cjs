const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../draw-overlay.js'), 'utf8');

function setup({ root = true, failRegistration = false, available = true, failCanvas = false, failListener = false } = {}) {
  const tools = new Map(), events = new Map(), frames = new Map(), calls = [], warnings = [];
  let frameId = 0, targets = [];
  const context = new Proxy({ measureText: text => ({ width: text.length * 7 }) }, {
    get: (object, key) => key in object ? object[key] : (...args) => calls.push([key, ...args])
  });
  const canvas = { style: {}, attributes: {}, getContext() { if (failCanvas) throw new Error('Canvas failed'); return context; },
    setAttribute(key, value) { this.attributes[key] = value; },
    remove() { this.mounted = false; } };
  const document = { documentElement: root ? { appendChild(node) { node.mounted = true; } } : null,
    createElement: () => canvas,
    querySelectorAll(selector) { if (selector === '[') throw new Error('Invalid selector'); return targets; },
    addEventListener(name, fn) { events.set(name, fn); } };
  if (available) document.modelContext = { registerTool(tool, { signal }) {
    if (failRegistration && tool.name === 'clear_drawing') throw new Error('Registration blocked');
    tools.set(tool.name, tool);
    signal.addEventListener('abort', () => tools.delete(tool.name));
  } };
  const window = { innerWidth: 800, innerHeight: 600, devicePixelRatio: 2,
    addEventListener(name, fn, { signal }) {
      if (failListener && name === 'keydown') throw new Error('Listener failed');
      events.set(name, fn);
      signal.addEventListener('abort', () => events.delete(name));
    } };
  const sandbox = vm.createContext({ document, window, AbortController,
    CSS: { supports: (_, color) => color !== 'invalid' },
    getComputedStyle: element => element.style,
    requestAnimationFrame(fn) { const id = ++frameId; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); }, console: { warn(...args) { warnings.push(args); } } });
  vm.runInContext(source, sandbox);
  return { tools, window, document, canvas, calls, events, frames, warnings,
    run() { vm.runInContext(source, sandbox); },
    draw: input => tools.get('draw_shape').execute(input),
    clear: input => tools.get('clear_drawing').execute(input),
    target(box = { x: 100, y: 100, width: 80, height: 40 }) {
      const element = { style: { visibility: 'visible', opacity: '1' }, box,
        getClientRects: () => [1],
        getBoundingClientRect() { const b = this.box; return { ...b, top: b.y, left: b.x, right: b.x + b.width, bottom: b.y + b.height }; } };
      targets = [element]; return element;
    },
    missing() { targets = []; },
    ambiguous() { targets = [1, 2]; },
    tick() { const pending = [...frames.values()]; frames.clear(); for (const fn of pending) fn(); }
  };
}

test('legacy shapes persist through resize and use CSS pixels at high DPI', async () => {
  const app = setup();
  for (const shape of ['rect', 'circle', 'line', 'path']) {
    assert.equal((await app.draw({ shape, points: [{ x: 1, y: 2 }, { x: 3, y: 4 }] })).status, 'drawn');
  }
  app.tick();
  assert.equal(app.canvas.width, 1600);
  assert.ok(app.calls.some(call => JSON.stringify(call) === JSON.stringify(['setTransform', 2, 0, 0, 2, 0, 0])));
  const before = app.calls.filter(call => call[0] === 'strokeRect').length;
  app.window.innerWidth = 900;
  app.events.get('resize')(); app.tick();
  assert.equal(app.canvas.width, 1800);
  assert.equal(app.calls.filter(call => call[0] === 'strokeRect').length, before + 1);
  assert.equal(app.frames.size, 0);
});

test('callouts track moving and replaced elements and hide missing targets', async () => {
  const app = setup(); const target = app.target();
  assert.equal((await app.draw({ id: 'help', shape: 'callout', selector: '#save', text: '1. Save changes' })).status, 'drawn');
  app.tick();
  assert.ok(app.calls.some(call => call[0] === 'fillText' && call[1] === '1. Save changes'));
  assert.ok(app.calls.some(call => JSON.stringify(call) === JSON.stringify(['strokeRect', 96, 96, 88, 48])));
  target.box.y = 200; app.calls.length = 0; app.tick();
  assert.ok(app.calls.some(call => call[0] === 'strokeRect' && call[2] === 196));
  app.missing(); app.calls.length = 0; app.tick();
  assert.equal(app.calls.filter(call => call[0] === 'strokeRect').length, 0);
  assert.equal(app.canvas.attributes['aria-label'], 'No page annotations');
  app.target({ x: 300, y: 300, width: 60, height: 30 }); app.tick();
  assert.ok(app.calls.some(call => call[0] === 'strokeRect' && call[1] === 296));
});

test('IDs replace annotations and clear selectively; Escape clears without consuming event', async () => {
  const app = setup(); app.target();
  await app.draw({ id: 'step', shape: 'callout', selector: '#save', text: 'Old' });
  await app.draw({ id: 'step', shape: 'callout', selector: '#save', text: 'New' });
  const other = await app.draw({ shape: 'arrow', x: 10, y: 10, x2: 50, y2: 80 });
  app.tick();
  assert.ok(!app.calls.some(call => call[1] === 'Old'));
  assert.equal((await app.clear({ id: 'step' })).removed, 1);
  assert.equal((await app.clear({ id: 'step' })).removed, 0);
  app.events.get('keydown')({ key: 'Escape', preventDefault() { throw new Error('Must not consume Escape'); } });
  assert.equal((await app.clear({ id: other.id })).removed, 0);
  assert.equal(app.frames.size, 0);
});

test('invalid inputs return errors and preserve existing annotations', async () => {
  const app = setup();
  await app.draw({ id: 'keep', shape: 'rect' });
  for (const input of [null, {}, { shape: 'unknown' }, { shape: 'circle', radius: -1 },
    { shape: 'path', points: [] }, { shape: 'path', points: [{ x: NaN, y: 0 }, { x: 1, y: 1 }] },
    { shape: 'rect', color: 'invalid' }, { shape: 'rect', x: Infinity }, { shape: 'text', text: '' },
    { shape: 'callout', text: 'hello' }, { shape: 'rect', selector: '[' },
    { shape: 'rect', selector: '#missing' }, { id: 'keep', shape: 'circle', radius: 0 }]) {
    assert.equal((await app.draw(input)).status, 'error', JSON.stringify(input));
  }
  app.ambiguous();
  assert.equal((await app.draw({ shape: 'rect', selector: '.many' })).status, 'error');
  assert.equal((await app.clear({ id: 2 })).status, 'error');
  assert.equal((await app.clear()).removed, 1);
});

test('text is drawn literally and label boxes stay inside normal viewports', async () => {
  const app = setup();
  await app.draw({ shape: 'text', text: '<script>alert(1)</script>', x: 790, y: 590 });
  app.tick();
  const box = app.calls.find(call => call[0] === 'fillRect');
  assert.ok(box[1] >= 8 && box[1] + box[3] <= 792);
  assert.ok(box[2] >= 8 && box[2] + box[4] <= 592);
  assert.ok(app.calls.some(call => call[0] === 'fillText' && call[1].includes('<script>')));
});

test('registration failure rolls back and permits retry; duplicate injection is inert', () => {
  const app = setup({ failRegistration: true });
  assert.equal(app.tools.size, 0);
  assert.equal(app.canvas.mounted, false);
  assert.equal(app.window.__webmcpDrawOverlay, undefined);
  app.document.modelContext.registerTool = tool => app.tools.set(tool.name, tool);
  app.run();
  assert.equal(app.tools.size, 2);
  assert.equal(app.window.__webmcpDrawOverlay, true);
  const first = app.tools.get('draw_shape'); app.run();
  assert.equal(app.tools.get('draw_shape'), first);
});

test('waits for document root at document_start and tolerates unavailable WebMCP', () => {
  const absent = setup({ available: false });
  assert.equal(absent.canvas.mounted, undefined);
  const app = setup({ root: false });
  assert.equal(app.tools.size, 0);
  app.document.documentElement = { appendChild(node) { node.mounted = true; } };
  app.events.get('DOMContentLoaded')();
  assert.equal(app.tools.size, 2);
});

test('annotation limit is bounded and existing IDs can still be updated', async () => {
  const app = setup();
  for (let i = 0; i < 100; i++) assert.equal((await app.draw({ id: String(i), shape: 'rect' })).status, 'drawn');
  assert.equal((await app.draw({ shape: 'rect' })).status, 'error');
  assert.equal((await app.draw({ id: '0', shape: 'text', text: 'Updated' })).status, 'drawn');
  assert.equal((await app.clear()).removed, 100);
});

test('non-object clear input cannot accidentally clear annotations', async () => {
  const app = setup();
  await app.draw({ id: 'keep', shape: 'rect' });
  for (const input of [null, false, 1, 'all', []]) assert.equal((await app.clear(input)).status, 'error');
  assert.equal((await app.clear({ id: 'keep' })).removed, 1);
});

test('unused payloads do not enter rendering or the accessible description', async () => {
  const app = setup();
  const cyclic = {}; cyclic.self = cyclic;
  assert.equal((await app.draw({ shape: 'rect', extra: cyclic, points: cyclic, text: cyclic })).status, 'drawn');
  assert.doesNotThrow(() => app.tick());
  assert.equal(app.canvas.attributes['aria-label'], 'rect annotation');
});

test('validation accepts exact boundaries and rejects values outside them', async () => {
  const app = setup(); app.target();
  const cases = [
    [{ shape: 'rect', x: -100000, y: 100000 }, { shape: 'rect', x: -100001 }],
    [{ shape: 'rect', width: 100000, height: Number.MIN_VALUE }, { shape: 'rect', width: 100001 }],
    [{ shape: 'circle', radius: 100000 }, { shape: 'circle', radius: 100001 }],
    [{ shape: 'rect', lineWidth: 1 }, { shape: 'rect', lineWidth: 0.99 }],
    [{ shape: 'rect', lineWidth: 50 }, { shape: 'rect', lineWidth: 50.01 }],
    [{ shape: 'text', text: 'a'.repeat(240) }, { shape: 'text', text: 'a'.repeat(241) }],
    [{ shape: 'rect', id: 'a'.repeat(128) }, { shape: 'rect', id: 'a'.repeat(129) }],
    [{ shape: 'rect', selector: '#'+ 'a'.repeat(999) }, { shape: 'rect', selector: '#'+ 'a'.repeat(1000) }],
    [{ shape: 'rect', color: '#fff' + ' '.repeat(252) }, { shape: 'rect', color: '#fff' + ' '.repeat(253) }],
    [{ shape: 'path', points: Array.from({ length: 2000 }, () => ({ x: -100000, y: 100000 })) },
      { shape: 'path', points: Array.from({ length: 2001 }, () => ({ x: 0, y: 0 })) }]
  ];
  for (const [valid, invalid] of cases) {
    assert.equal((await app.draw(valid)).status, 'drawn');
    assert.equal((await app.draw(invalid)).status, 'error');
    await app.clear();
  }
  for (const input of [{ shape: 'text', text: ' ' }, { shape: 'rect', id: ' ' },
    { shape: 'rect', selector: '' }, { shape: 'arrow', selector: '#target' },
    { shape: 'rect', placement: 'elsewhere' }, { shape: 'rect', height: 0 }]) {
    assert.equal((await app.draw(input)).status, 'error');
  }
});

test('canvas and listener setup failures warn once and leave no resources', () => {
  for (const options of [{ failCanvas: true }, { failListener: true }]) {
    const app = setup(options);
    assert.equal(app.warnings.length, 1);
    assert.equal(app.tools.size, 0);
    assert.equal(app.events.size, 0);
    assert.equal(app.canvas.mounted, false);
    assert.equal(app.window.__webmcpDrawOverlay, undefined);
  }
});

test('unchanged anchors do not redraw; selectively clearing the last anchor stops tracking', async () => {
  const app = setup(); app.target();
  await app.draw({ id: 'anchor', shape: 'rect', selector: '#target' });
  await app.draw({ id: 'fixed', shape: 'rect' });
  app.tick(); app.calls.length = 0; app.tick();
  assert.equal(app.calls.length, 0);
  assert.equal(app.frames.size, 1);
  assert.equal((await app.clear({ id: 'anchor' })).removed, 1);
  assert.equal(app.frames.size, 0);
  assert.equal((await app.clear({ id: 'fixed' })).removed, 1);
});

test('callout placements and edge clamping stay within a normal viewport', async () => {
  const app = setup(); app.target({ x: 350, y: 250, width: 80, height: 40 });
  for (const placement of ['left', 'right', 'top', 'bottom', 'auto']) {
    await app.draw({ id: 'help', shape: 'callout', selector: '#target', text: 'Help', placement });
    app.calls.length = 0; app.tick();
    const [, x, y, width, height] = app.calls.find(call => call[0] === 'fillRect');
    assert.ok(x >= 8 && x + width <= 792 && y >= 8 && y + height <= 592);
    if (placement === 'left') assert.ok(x + width < 350);
    if (placement === 'right') assert.ok(x > 430);
  }
  app.target({ x: 770, y: 570, width: 20, height: 20 }); app.calls.length = 0; app.tick();
  const [, x, y, width, height] = app.calls.find(call => call[0] === 'fillRect');
  assert.ok(x >= 8 && x + width <= 792 && y >= 8 && y + height <= 592);
});

test('DPR changes redraw anchored annotations without changing CSS geometry', async () => {
  const app = setup(); app.target();
  await app.draw({ shape: 'rect', selector: '#target' }); app.tick();
  app.calls.length = 0; app.window.devicePixelRatio = 3; app.tick();
  assert.equal(app.canvas.width, 2400);
  assert.ok(app.calls.some(call => JSON.stringify(call) === JSON.stringify(['setTransform', 3, 0, 0, 3, 0, 0])));
  assert.ok(app.calls.some(call => JSON.stringify(call) === JSON.stringify(['strokeRect', 96, 96, 88, 48])));
});
