const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const source = fs.readFileSync(require('node:path').join(__dirname, '../draw-overlay.js'), 'utf8');

function setup({ root = true, failRegistration = false, available = true } = {}) {
  const tools = new Map(), events = new Map(), frames = new Map(), calls = [];
  let frameId = 0, targets = [];
  const context = new Proxy({ measureText: text => ({ width: text.length * 7 }) }, {
    get: (object, key) => key in object ? object[key] : (...args) => calls.push([key, ...args])
  });
  const canvas = { style: {}, attributes: {}, getContext: () => context,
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
    addEventListener(name, fn) { events.set(name, fn); } };
  const sandbox = vm.createContext({ document, window, AbortController,
    CSS: { supports: (_, color) => color !== 'invalid' },
    getComputedStyle: element => element.style,
    requestAnimationFrame(fn) { const id = ++frameId; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); }, console: { warn() {} } });
  vm.runInContext(source, sandbox);
  return { tools, window, document, canvas, calls, events, frames,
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
