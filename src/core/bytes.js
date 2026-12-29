// Binary files. Many hosts hand an unknown file type out as a download, or not at all; text always arrives. So a build carries
// meshes as deflated base64 text (vite.config.js packs them) and the page unpacks them here; in development the raw file is read.
const raw = path => fetch(new URL(path, document.baseURI)).then(r => { if (!r.ok) throw new Error(`${path}: ${r.status}`); return r; });
export async function bytes(path) {
  if (!import.meta.env.PROD) return (await raw(path)).arrayBuffer();
  const s = await (await raw(path + '.txt')).text(); let u;
  if (Uint8Array.fromBase64) u = Uint8Array.fromBase64(s); else { const b = atob(s); u = new Uint8Array(b.length); for (let i = 0; i < u.length; i++) u[i] = b.charCodeAt(i); }
  return new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer();
}
