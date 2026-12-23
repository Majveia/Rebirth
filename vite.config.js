import { defineConfig } from 'vite';
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';

// meshes leave the build as text (see src/core/bytes.js)
const meshesAsText = () => { let out; return { name: 'meshes-as-text', apply: 'build', configResolved(c) { out = path.resolve(c.root, c.build.outDir, 'mesh'); },
  closeBundle() { if (!fs.existsSync(out)) return; for (const f of fs.readdirSync(out)) if (/\.(kit|bin)$/.test(f)) { const p = path.join(out, f); fs.writeFileSync(p + '.txt', zlib.deflateRawSync(fs.readFileSync(p), { level: 9 }).toString('base64')); fs.rmSync(p); } } }; };

export default defineConfig({
  base: './',
  plugins: [meshesAsText()],
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  server: { host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } }, // worktrees share node_modules through a symlink
  optimizeDeps: { include: ['three', 'three-mesh-bvh'] },
});
