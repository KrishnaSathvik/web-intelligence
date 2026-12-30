import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import product from './product.json' with { type: 'json' };

const app = process.env.APP ?? 'http://localhost:4310';
export default defineConfig({
  root: 'web',
  plugins: [react(), { name: 'name', transformIndexHtml: (h) => h.replaceAll('%NAME%', product.name) }],
  build: { outDir: '../dist', emptyOutDir: true, assetsInlineLimit: 0 },
  server: { port: 5173, proxy: { '/api': app, '/asset': app, '/v1': app, '/mcp': app } },
});
