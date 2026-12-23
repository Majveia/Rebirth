// What a realm costs in memory: geometry, textures, JS heap.   node tools/mem.mjs nox [q]
import { chromium } from 'playwright'; import { spawn } from 'node:child_process';
const realm = process.argv[2] || 'nox', q = process.argv[3] || 'high', port = 7300 + process.pid % 900, srv = spawn('npx', ['vite', 'preview', '--port', port, '--strictPort', '--logLevel', 'error'], { stdio: 'ignore', detached: true });
for (let i = 0; i < 160; i++) { try { await fetch(`http://localhost:${port}/`); break; } catch { await new Promise(r => setTimeout(r, 250)); } }
const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 320, height: 180 } }), cdp = await p.context().newCDPSession(p); await cdp.send('Performance.enable'); const heap = async () => { await cdp.send('HeapProfiler.collectGarbage'); const m = Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map(x => [x.name, x.value])); return { js: (m.JSHeapUsedSize / 1e6).toFixed(0) + ' MB', total: (m.JSHeapTotalSize / 1e6).toFixed(0) + ' MB' }; };
try {
  await p.goto(`http://localhost:${port}/?test=1&w=320&h=180&realm=${realm}&q=${q}`); await p.waitForFunction(() => window.RB?.world?.live, null, { timeout: 110000 }); console.log('loaded', await heap()); await p.evaluate(() => RB.run(3, 1 / 60, true)); console.log('after 3 frames', await heap(), await p.evaluate(async () => { const m = await performance.measureUserAgentSpecificMemory?.().catch(() => null); return m ? (m.bytes / 1e6).toFixed(0) + ' MB' : 'n/a'; }));
  console.log(await p.evaluate(() => {
    const seen = new Set(), rows = {}; let total = 0; const add = (k, n) => { rows[k] = (rows[k] || 0) + n; total += n; };
    const geo = (g, name) => { if (!g || seen.has(g)) return; seen.add(g); const a = [...Object.values(g.attributes), g.index].filter(Boolean); for (const x of a) { const arr = (x.data || x).array; if (!arr || seen.has(arr.buffer)) continue; seen.add(arr.buffer); add(name, arr.buffer.byteLength); } };
    for (const r of [RB.engine.scene, RB.engine.fx]) r.traverse(o => geo(o.geometry, 'geo ' + (o.name || o.material?.name || o.type))); const s = RB.world.solids; if (s.geometry) { geo(s.geometry, 'solids geometry'); add('solids bvh', (s.bvh._roots || []).reduce((a, r) => a + r.byteLength, 0)); }
    const t = RB.engine.renderer?.info?.memory; return { totalMB: +(total / 1e6).toFixed(1), info: t, top: Object.entries(rows).sort((a, b) => b[1] - a[1]).slice(0, 22).map(([k, v]) => k + ' ' + (v / 1e6).toFixed(1)) };
  }));
} catch (e) { console.log('failed', e.message.slice(0, 300)); }
await b.close(); try { process.kill(-srv.pid); } catch { /* gone */ }
