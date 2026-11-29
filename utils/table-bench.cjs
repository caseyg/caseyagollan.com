/**
 * How tables hold up as they grow: opens made-up tables of N things (copies of real saved tables,
 * set side by side) in a phone-sized or desktop browser and reports time to open, page elements,
 * script memory and frame times while panning. See docs/tables/scaling.md.
 *
 *   TABLES=dir/with/table-json SRC=id1,id2 N=500,1000,2000 node utils/table-bench.cjs
 *
 * TABLES holds tables as saved (`tables/<id>.json` from the bucket); SRC names the ones to copy.
 * URL is the site (default a dev server at http://localhost:5173); a production build is the
 * honest measure. DESKTOP=1 for a desktop window at full speed (the default is a phone with the
 * processor slowed 4x), PROFILE=1 to list where the site's own code spends time while panning,
 * NOARROWS=1 to leave arrows out. Chromium only: it says nothing about Safari's memory limit.
 */
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');
const URL_BASE = process.env.URL || 'http://localhost:5173';
if (!process.env.TABLES || !process.env.SRC) { console.error('Set TABLES (a folder of saved tables) and SRC (their ids).'); process.exit(1); }
const srcs = process.env.SRC.split(',').map((id) => JSON.parse(fs.readFileSync(path.join(process.env.TABLES, id + '.json'), 'utf8')));
/** The schema of the table saved last: older copies are brought up to it by the defaults below. */
const schema = srcs.toSorted((a, b) => String(b.updated).localeCompare(String(a.updated)))[0].document.schema;
const PICTURE = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="600"><rect width="800" height="600" fill="#36c"/><circle cx="400" cy="300" r="200" fill="#c33"/></svg>';
function synth(n, opts = {}) {
  const base = srcs[0];
  const store = {};
  for (const [k, r] of Object.entries(base.document.store)) if (r.typeName === 'document' || r.typeName === 'page') store[k] = r;
  const page = Object.values(store).find((r) => r.typeName === 'page').id;
  let count = 0, copy = 0, col = 0, x0 = 0, y0 = 0, rowH = 0;
  while (count < n) {
    const src = srcs[copy % srcs.length];
    const recs = Object.values(src.document.store).filter((r) => r.typeName === 'shape' || r.typeName === 'binding');
    const shapes = recs.filter((r) => r.typeName === 'shape' && (!opts.noArrows || r.type !== 'arrow'));
    const top = shapes.filter((s) => s.parentId.startsWith('page:'));
    const minX = Math.min(...top.map((s) => s.x)), minY = Math.min(...top.map((s) => s.y));
    const w = Math.max(...top.map((s) => s.x)) - minX + 600, h = Math.max(...top.map((s) => s.y)) - minY + 600;
    const map = (id) => id + '_c' + copy;
    for (const r of recs) {
      if (opts.noArrows && (r.typeName === 'binding' || r.type === 'arrow')) continue;
      const c = JSON.parse(JSON.stringify(r));
      c.id = map(r.id);
      if (c.type === 'site-block') c.props = { hideMeta: false, ref: '', form: '', quote: '', marked: false, crop: null, ...c.props };
      if (c.typeName === 'shape') {
        if (c.parentId.startsWith('page:')) { c.parentId = page; c.x = c.x - minX + x0; c.y = c.y - minY + y0; } else c.parentId = map(c.parentId);
        count++;
      } else { c.fromId = map(c.fromId); c.toId = map(c.toId); }
      store[c.id] = c;
    }
    copy++; col++; x0 += w; rowH = Math.max(rowH, h);
    if (col >= Math.ceil(Math.sqrt(n / 120))) { col = 0; x0 = 0; y0 += rowH; rowH = 0; }
  }
  return { ...base, id: 'bench00001', name: 'Bench', document: { schema, store } };
}
(async () => {
  const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
  const out = [];
  for (const n of (process.env.N || '200,500,1000,2000,4000').split(',').map(Number)) {
    const table = synth(n, { noArrows: !!process.env.NOARROWS });
    const shapes = Object.values(table.document.store).filter((r) => r.typeName === 'shape');
    const bytes = JSON.stringify(table.document).length;
    const phone = process.env.DESKTOP ? { viewport: { width: 1440, height: 900 } } : { ...devices['iPhone 13'] };
    const ctx = await browser.newContext(phone);
    const page = await ctx.newPage();
    const cdp = await ctx.newCDPSession(page); if (process.env.DEBUG) { page.on('console', (m) => m.type()==='error' && console.log('ERR', m.text().slice(0,400))); page.on('pageerror', (e) => console.log('PAGEERR', String(e).slice(0,400))); }
    await cdp.send('Performance.enable');
    if (!process.env.DESKTOP) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
    await page.route((u) => u.origin !== new URL(URL_BASE).origin || u.pathname.startsWith('/api/screenshot') || u.pathname.startsWith('/api/sources') , (route) => {
      const t = route.request().resourceType();
      if (t === 'image') return route.fulfill({ body: PICTURE, contentType: 'image/svg+xml' });
      return route.fulfill({ status: 404, body: '' });
    });
    await page.addInitScript((t) => {
      try { localStorage.setItem('tables-demo-store', JSON.stringify({ [t.id]: t })); sessionStorage.setItem('tables-demo', '1'); } catch (e) { window.__quota = String(e); }
      window.__long = 0;
      new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__long += e.duration; }).observe({ entryTypes: ['longtask'] });
    }, table);
    const row = { n: shapes.length, blocks: shapes.filter((s) => s.type === 'site-block').length, arrows: shapes.filter((s) => s.type === 'arrow').length, docKB: Math.round(bytes / 1024) };
    try {
      const t0 = Date.now();
      await page.goto(URL_BASE + '/tables/bench00001?owner=demo', { waitUntil: 'domcontentloaded' });
      await page.waitForSelector('.tl-shape', { timeout: +(process.env.TO||180000), state: 'attached' });
      await page.waitForFunction(() => { const h = document.querySelector('.tl-container')?.closest('[style*="opacity"], .host, div'); return document.querySelectorAll('.tl-shape').length > 0 && performance.now() > 0; });
      await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(r, 0)))));
      row.openS = +((Date.now() - t0) / 1000).toFixed(1);
      await page.waitForTimeout(3000);
      const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      row.nodes = m.Nodes; row.heapMB = Math.round(m.JSHeapUsedSize / 1048576);
      Object.assign(row, await page.evaluate(() => { const s = [...document.querySelectorAll('.tl-shape')]; return { mounted: s.length, shown: s.filter((e) => e.style.display !== 'none').length, imgs: document.querySelectorAll('.tl-shape img').length, imgsLoaded: [...document.querySelectorAll('.tl-shape img')].filter((i) => i.complete && i.naturalWidth).length, quota: window.__quota, longOpenS: +(window.__long / 1000).toFixed(1) }; }));
      const frames = async (label, act) => {
        await page.evaluate(() => { window.__f = []; let last = performance.now(); window.__run = true; const tick = (t) => { window.__f.push(t - last); last = t; if (window.__run) requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
        await act();
        const f = await page.evaluate(() => { window.__run = false; return window.__f.slice(1).sort((a, b) => a - b); });
        row[label + 'Med'] = Math.round(f[Math.floor(f.length / 2)] || 0); row[label + 'P95'] = Math.round(f[Math.floor(f.length * 0.95)] || 0);
      };
      const vp = page.viewportSize();
      // pan at zoom-to-fit (everything in view)
      await frames('fitPan', async () => { for (let i = 0; i < 30; i++) { await page.mouse.move(vp.width / 2, vp.height / 2); await page.mouse.wheel(i % 2 ? 40 : -40, i % 2 ? 40 : -40); await page.waitForTimeout(16); } });
      // zoom in to roughly reading size, then pan
      await page.keyboard.down('Control'); for (let i = 0; i < 40; i++) { await page.mouse.wheel(0, -120); await page.waitForTimeout(30); if (i % 5 === 4 && (await page.evaluate(() => { const z = document.querySelector('.tl-shapes, .tl-html-layer'); const m = z && getComputedStyle(z).transform.match(/matrix\(([^,]+)/); return m ? +m[1] : 0; })) >= 0.9) break; } await page.keyboard.up('Control');
      await page.waitForTimeout(1500);
      row.zoom = await page.evaluate(() => { const z = document.querySelector('.tl-html-layer'); const m = z && getComputedStyle(z).transform.match(/matrix\(([^,]+)/); return m ? +(+m[1]).toFixed(2) : 0; }); row.shownAt100 = await page.evaluate(() => [...document.querySelectorAll('.tl-shape')].filter((e) => e.style.display !== 'none').length);
      if (process.env.PROFILE) { await cdp.send('Profiler.enable'); await cdp.send('Profiler.start'); }
      await frames('closePan', async () => { for (let i = 0; i < 40; i++) { await page.mouse.wheel(i < 20 ? 60 : -60, i < 20 ? 60 : -60); await page.waitForTimeout(16); } });
      if (process.env.PROFILE) { const { profile } = await cdp.send('Profiler.stop'); const self = {}; const dt = profile.timeDeltas; const byId = Object.fromEntries(profile.nodes.map((x) => [x.id, x])); const par = {}; profile.nodes.forEach((x) => (x.children || []).forEach((c) => (par[c] = x.id))); const name = (id) => { const f = byId[id].callFrame; return f.functionName + ' ' + f.url.split('/').slice(-1)[0].split('?')[0] + ':' + f.lineNumber; }; profile.samples.forEach((id, i) => { const seen = new Set(); for (let n = id; n; n = par[n]) { const k = name(n); if (seen.has(k)) continue; seen.add(k); self[k] = (self[k] || 0) + dt[i] / 1000; } }); const top = Object.entries(self).filter(([k]) => !/tldraw\.js|chunk-|^\(|^ :|:-1$/.test(k) || /Culling|culled|Shape |useValue/.test(k)).sort((a, b) => b[1] - a[1]).slice(0, 40); console.log(top.map(([k, v]) => Math.round(v) + 'ms ' + k).join('\n')); }
      await page.waitForTimeout(1500);
      const m2 = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((x) => [x.name, x.value]));
      row.heapAfterMB = Math.round(m2.JSHeapUsedSize / 1048576);
      row.imgsLoadedAfter = await page.evaluate(() => [...document.querySelectorAll('.tl-shape img')].filter((i) => i.complete && i.naturalWidth).length);
    } catch (e) { row.error = String(e).slice(0, 200); }
    console.log(JSON.stringify(row));
    out.push(row);
    await ctx.close();
  }
  await browser.close();
})();
