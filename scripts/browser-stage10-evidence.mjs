// Real Chrome CDP browser verification for Stage 10.09:
// - Desktop (1440x900 DPR 1) & Mobile (390x844 DPR 2) UI playthroughs
// - Tech tree (Company & Nation), Save/Continue round-trip, zero console/page errors
// - Huge Conflict (radius 90, 24,571 tiles) 10s benchmarks with 25+ running vehicles + interactive pan/zoom
// Usage: npm run build && npx vite preview packages/web --port 4173, then node scripts/browser-stage10-evidence.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createHugeConflictFixture, describeWorkload } from './stage10-fixtures.mjs';

const CDP_URL = 'http://localhost:29229';
const APP_URL = 'http://localhost:4173';
const OUT_DIR = path.resolve('docs/evidence/stage-10.09');
fs.mkdirSync(OUT_DIR, { recursive: true });

class CdpClient {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.id = 0;
    this.pending = new Map();
    this.consoleErrors = [];
    this.pageErrors = [];
  }
  async connect() {
    this.ws = new WebSocket(this.wsUrl);
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method === 'Runtime.exceptionThrown') {
        this.pageErrors.push(msg.params.exceptionDetails?.text ?? JSON.stringify(msg.params));
      } else if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
        this.consoleErrors.push(msg.params.args.map((a) => a.value ?? a.description ?? '').join(' '));
      }
    });
  }
  async enablePage() {
    await this.send('Page.enable');
    await this.send('Runtime.enable');
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((resolve, reject) => this.pending.set(id, { resolve, reject }));
  }
  async eval(expression) {
    const res = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (res.exceptionDetails) {
      throw new Error(res.exceptionDetails.exception?.description ?? res.exceptionDetails.text ?? 'Eval failed');
    }
    return res.result?.value;
  }
  async setViewport(width, height, deviceScaleFactor = 1, mobile = false) {
    await this.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
  }
  async navigate(url) {
    await this.send('Page.navigate', { url });
    await sleep(1200);
  }
  async screenshot(filename) {
    const { data } = await this.send('Page.captureScreenshot', { format: 'png' });
    const full = path.join(OUT_DIR, filename);
    fs.writeFileSync(full, Buffer.from(data, 'base64'));
    return full;
  }
  close() {
    this.ws?.close();
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// Disposable context: the app has one save slot per origin, so never share the profile's IndexedDB.
async function openIsolatedPage() {
  const res = await fetch(`${CDP_URL}/json/version`);
  if (!res.ok) throw new Error(`Failed to reach Chrome CDP: ${res.status}`);
  const { webSocketDebuggerUrl } = await res.json();
  const browser = new CdpClient(webSocketDebuggerUrl);
  await browser.connect();
  const { browserContextId } = await browser.send('Target.createBrowserContext', { disposeOnDetach: true });
  try {
    const { targetId } = await browser.send('Target.createTarget', { url: 'about:blank', browserContextId });
    const pageUrl = new URL(webSocketDebuggerUrl);
    pageUrl.pathname = `/devtools/page/${targetId}`;
    return { browser, browserContextId, pageUrl: pageUrl.href };
  } catch (error) {
    browser.close();
    throw error;
  }
}

// Both functions below are serialised and run in the page.
function withGameStore(mode, use) {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('civtransport-local-saves', 1);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const tx = open.result.transaction('games', mode);
      const request = use(tx.objectStore('games'));
      tx.oncomplete = () => { open.result.close(); resolve(request.result); };
      tx.onerror = () => { open.result.close(); reject(tx.error); };
    };
  });
}
function measureFrames(durationMs, interactive) {
  return new Promise((resolve) => {
    const canvas = document.querySelector('canvas');
    const rect = canvas.getBoundingClientRect();
    const key = (type, value) => window.dispatchEvent(new KeyboardEvent(type, { key: value }));
    const deltas = [];
    const start = performance.now();
    let last = start;
    let held = null;
    let tick = 0;
    function step(now) {
      deltas.push(now - last);
      last = now;
      tick++;
      if (interactive) {
        if (tick % 10 === 0) {
          canvas.dispatchEvent(new WheelEvent('wheel', {
            deltaY: tick % 20 === 0 ? 120 : -120, clientX: rect.width / 2, clientY: rect.height / 2, bubbles: true, cancelable: true,
          }));
        }
        const next = tick % 60 < 30 ? 'd' : 'a';
        if (next !== held) {
          if (held) key('keyup', held);
          key('keydown', next);
          held = next;
        }
      }
      if (now - start < durationMs) {
        requestAnimationFrame(step);
        return;
      }
      if (held) key('keyup', held);
      const sorted = [...deltas].sort((a, b) => a - b);
      const mean = deltas.reduce((a, b) => a + b, 0) / deltas.length;
      resolve({
        durationMs: Math.round(now - start),
        frames: deltas.length,
        meanMs: Number(mean.toFixed(2)),
        p95Ms: Number(sorted[Math.floor(sorted.length * 0.95)].toFixed(2)),
        maxMs: Number(sorted[sorted.length - 1].toFixed(2)),
        fps: Number((1000 / mean).toFixed(1)),
        resolution: window.innerWidth + 'x' + window.innerHeight,
        dpr: window.devicePixelRatio,
      });
    }
    requestAnimationFrame(step);
  });
}

const results = {
  generatedAt: new Date().toISOString(),
  desktop: {},
  mobile: {},
  hugeBenchmark: {},
  errors: { console: [], page: [] },
};

const { browser, browserContextId, pageUrl } = await openIsolatedPage();
const cdp = new CdpClient(pageUrl);

try {
  await cdp.connect();
  await cdp.enablePage();
  await cdp.setViewport(1440, 900, 1, false);
  await cdp.navigate(APP_URL);
  await sleep(1000);

  // 1. Desktop Start Menu
  results.desktop.startTitle = await cdp.eval(`document.querySelector('#game-title')?.textContent?.trim()`);
  results.desktop.mapSizes = await cdp.eval(`[...document.querySelectorAll('input[name="radius"]')].map(i => i.value)`);
  await cdp.screenshot('desktop-start-menu.png');

  // Start Small Peaceful Seed 42
  await cdp.eval(`(() => {
    const r = document.querySelector('input[name="radius"][value="15"]');
    if (r) r.checked = true;
    const m = document.querySelector('input[name="mode"][value="peaceful"]');
    if (m) m.checked = true;
    const s = document.querySelector('#world-seed');
    if (s) { s.value = '42'; s.dispatchEvent(new Event('input', { bubbles: true })); }
    document.querySelector('[data-start]')?.click();
  })()`);
  await sleep(1500);

  // Click Quickstart (open More first if hidden, or click directly)
  await cdp.eval(`(() => {
    document.querySelector('[data-action="quickstart"]')?.click();
  })()`);
  await sleep(1500);
  results.desktop.canvasSize = await cdp.eval(`(() => {
    const c = document.querySelector('canvas');
    return c ? { w: c.width, h: c.height, cssW: c.clientWidth, cssH: c.clientHeight } : null;
  })()`);
  await cdp.screenshot('desktop-gameplay-land.png');

  // Open Tech Tree (Company & Nation)
  await cdp.eval(`document.querySelector('[data-action="tech"]')?.click()`);
  await sleep(600);
  results.desktop.techDrawerOpen = await cdp.eval(`Boolean(document.querySelector('#tech-drawer-host')?.innerHTML.trim())`);
  results.desktop.companyTechButtons = await cdp.eval(`document.querySelectorAll('#tech-drawer-host button').length`);
  await cdp.screenshot('desktop-tech-company.png');

  // Switch to National tech tree tab
  await cdp.eval(`(() => {
    const btns = [...document.querySelectorAll('#tech-drawer-host button')];
    const nat = btns.find(b => /nation|civ/i.test(b.textContent || '') || b.dataset.track === 'civ');
    nat?.click();
  })()`);
  await sleep(500);
  await cdp.screenshot('desktop-tech-nation.png');

  // Close tech drawer, open Game Menu, Save game, reload and verify Continue
  await cdp.eval(`(() => {
    document.querySelector('[data-action="tech"]')?.click();
    document.querySelector('[data-action="game-menu"]')?.click();
  })()`);
  await sleep(500);
  const saveClicked = await cdp.eval(`(() => {
    const btns = [...document.querySelectorAll('dialog button, .game-menu button, button')];
    const saveBtn = btns.find(b => /save/i.test(b.textContent || '') && !b.disabled);
    if (saveBtn) { saveBtn.click(); return saveBtn.textContent.trim(); }
    return null;
  })()`);
  await sleep(1000);
  results.desktop.saveButton = saveClicked;

  // Reload to verify Continue game
  await cdp.navigate(APP_URL);
  await sleep(1200);
  results.desktop.saveInfoAfterReload = await cdp.eval(`document.querySelector('[data-save-info]')?.textContent?.trim()`);
  results.desktop.continueEnabled = await cdp.eval(`!document.querySelector('[data-continue]')?.disabled`);
  if (results.desktop.continueEnabled) {
    await cdp.eval(`document.querySelector('[data-continue]')?.click()`);
    await sleep(1200);
    results.desktop.resumedCanvasPresent = await cdp.eval(`Boolean(document.querySelector('canvas'))`);
  }

  // 2. Mobile viewport (390x844, DPR 2)
  await cdp.setViewport(390, 844, 2, true);
  await sleep(800);
  results.mobile.viewport = await cdp.eval(`({ innerWidth: window.innerWidth, innerHeight: window.innerHeight, dpr: window.devicePixelRatio, scrollWidth: document.documentElement.scrollWidth })`);
  await cdp.screenshot('mobile-gameplay.png');
  await cdp.eval(`document.querySelector('[data-action="tech"]')?.click()`);
  await sleep(600);
  results.mobile.techDrawerOpen = await cdp.eval(`Boolean(document.querySelector('#tech-drawer-host')?.innerHTML.trim())`);
  await cdp.screenshot('mobile-tech-tree.png');

  // 3. Huge Conflict benchmark: load a prepared save through Continue, so every vehicle order is real.
  await cdp.setViewport(1440, 900, 1, false);
  const hugeSim = createHugeConflictFixture();
  const loadHuge = async (zoom) => {
    await cdp.navigate(APP_URL);
    await sleep(1000);
    const save = {
      version: 1, savedAt: Date.now(), simulation: hugeSim.snapshot(),
      view: { camera: { x: 0, y: 0, zoom }, speed: 1, paused: false, tooltipsEnabled: true, showTransportBars: true },
    };
    await cdp.eval(`(${withGameStore})('readwrite', (store) => store.put(${JSON.stringify(save)}, 'current'))`);
    await cdp.navigate(APP_URL);
    await sleep(1500);
    await cdp.eval(`document.querySelector('[data-continue]').click()`);
    await sleep(4000);
    if (!(await cdp.eval(`Boolean(document.querySelector('canvas'))`))) throw new Error('Huge fixture did not load');
  };
  const savedWorkload = async () => {
    await cdp.eval(`document.querySelector('[data-action="game-menu"]').click()`);
    await sleep(500);
    await cdp.eval(`document.querySelector('[data-session="save"]').click()`);
    await sleep(3000);
    const { state, view } = await cdp.eval(`(${withGameStore})('readonly', (store) => store.get('current'))
      .then((save) => ({ state: save.simulation.state, view: save.view }))`);
    const workload = describeWorkload(state);
    if (workload.runningVehicles < 25) throw new Error(`Only ${workload.runningVehicles} vehicles running after timing`);
    return { ...workload, camera: view.camera };
  };
  results.hugeBenchmark.workloadBefore = describeWorkload(hugeSim.state);
  for (const [name, zoom, shot] of [
    ['steadyOverview10s', 0.45, 'desktop-huge-overview.png'],
    ['steadyZoom062_10s', 0.62, 'desktop-huge-zoom062.png'],
  ]) {
    await loadHuge(zoom);
    await cdp.screenshot(shot);
    const timing = await cdp.eval(`(${measureFrames})(10000, false)`);
    results.hugeBenchmark[name] = { ...timing, workloadAfter: await savedWorkload() };
  }
  await loadHuge(0.62);
  const interactive = await cdp.eval(`(${measureFrames})(10000, true)`);
  results.hugeBenchmark.interactivePanZoom10s = { ...interactive, workloadAfter: await savedWorkload() };

  results.errors.console = cdp.consoleErrors;
  results.errors.page = cdp.pageErrors;
  fs.writeFileSync(path.join(OUT_DIR, 'browser-evidence.json'), JSON.stringify(results, null, 2));
  console.log(JSON.stringify(results, null, 2));
} finally {
  cdp.close();
  await browser.send('Target.disposeBrowserContext', { browserContextId }).finally(() => browser.close());
}
