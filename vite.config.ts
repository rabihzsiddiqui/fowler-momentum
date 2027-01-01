import { defineConfig } from 'vite';
import { offline } from './tools/offline.ts';

export default defineConfig({
  base: './',
  assetsInclude: ['**/*.glb'],
  plugins: [offline()],
  server: { host: '127.0.0.1', port: 5173 },
  // Fonts go into the stylesheet: the page that hosts the game loads none from files, and text never shows in another typeface first.
  build: { target: 'es2022', chunkSizeWarningLimit: 1500, assetsInlineLimit: (file) => (file.endsWith('.woff2') ? true : undefined) },
});
