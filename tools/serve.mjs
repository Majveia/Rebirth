// A plain static server for the built page, with the same rules a published page lives under: own files only, no foreign hosts, a sandboxed frame.
// node tools/serve.mjs [port]        → http://localhost:port/         the page itself
//                                      http://127.0.0.1:port/__frame  the page inside a sandboxed frame of another origin
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url';
const DIST = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist'), TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', mp3: 'audio/mpeg', wav: 'audio/wav', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', json: 'application/json', woff2: 'font/woff2' };
export const CSP = "default-src 'none'; script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' data: https://fonts.gstatic.com; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self' data: blob:; worker-src 'self' blob:";
export function serve(port, { query = '' } = {}) {
  const log = [], srv = http.createServer((q, a) => {
    const u = new URL(q.url, 'http://x'); let f = decodeURIComponent(u.pathname); if (f === '/__frame') { a.writeHead(200, { 'content-type': TYPE.html }); return a.end(`<!doctype html><title>frame</title><body style="margin:0;background:#000"><iframe src="http://localhost:${port}/${u.search || query}" sandbox="allow-scripts allow-pointer-lock allow-forms" allow="autoplay; fullscreen; gamepad" style="border:0;width:100vw;height:100vh;display:block"></iframe>`); }
    if (f.endsWith('/')) f += 'index.html'; const p = path.join(DIST, path.normalize(f)); if (!p.startsWith(DIST) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { log.push('404 ' + f); a.writeHead(404); return a.end('not found'); }
    a.writeHead(200, { 'content-type': TYPE[p.split('.').pop()] || 'application/octet-stream', 'content-length': fs.statSync(p).size, 'content-security-policy': CSP, 'access-control-allow-origin': '*', 'cache-control': 'no-store' }); q.method === 'HEAD' ? a.end() : fs.createReadStream(p).pipe(a);
  }); return new Promise((ok, no) => { srv.on('error', no); srv.listen(port, () => ok({ port, log, close: () => srv.close() })); });
}
if (process.argv[1] === fileURLToPath(import.meta.url)) { const s = await serve(+process.argv[2] || 4173); console.log(`http://localhost:${s.port}/   http://127.0.0.1:${s.port}/__frame`); }
