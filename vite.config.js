import { defineConfig } from 'vite';
export default defineConfig({
  base: './',
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 4000 },
  server: { host: '127.0.0.1', hmr: false, watch: null, fs: { strict: false } }, // worktrees share node_modules through a symlink
  optimizeDeps: { include: ['three', 'three-mesh-bvh'] },
});
