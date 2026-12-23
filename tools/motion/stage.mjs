// One browser and one dev server behind one of the shared harness slots; cleans up after itself however it ends.
import { chromium } from 'playwright'; import { createServer } from 'vite'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const alive = p => { try { process.kill(p, 0); return true; } catch { return false; } }, sleep = ms => new Promise(r => setTimeout(r, ms));
export async function stage(tag) {
  const locks = process.env.RB_LOCKS || '/tmp/claude-0/s/245277838836/scratchpad/locks', cache = path.join(root, `node_modules/.vite-${tag}-${process.pid}`); fs.mkdirSync(locks, { recursive: true }); let lock;
  while (!lock) { for (let s = 0; s < 3 && !lock; s++) { const f = path.join(locks, 'slot' + s); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); lock = f; } catch { try { const p = +fs.readFileSync(f, 'utf8'); if (p && !alive(p)) fs.rmSync(f, { force: true }); } catch { /* raced */ } } } if (!lock) await sleep(400); }
  process.on('exit', () => { fs.rmSync(lock, { force: true }); fs.rmSync(cache, { recursive: true, force: true }); }); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
  const srv = await createServer({ root, configFile: path.join(root, 'vite.config.js'), logLevel: 'error', cacheDir: cache, server: { port: 5200 + process.pid % 3000, strictPort: false, hmr: false, watch: null, host: '127.0.0.1' } }); await srv.listen();
  const b = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] }); return { b, url: srv.resolvedUrls.local[0] + 'index.html', async close(code = 0) { await b.close(); await srv.close(); process.exit(code); } };
}
