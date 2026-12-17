import { defineConfig } from 'vite';
import path from 'path';

export default defineConfig({
  esbuild: {
    jsx: 'automatic',
  },
  resolve: {
    alias: {
      lenis: path.resolve(__dirname, './src/lib/lenis.ts'),
    },
  },
  server: {
    port: 5178,
    host: true,
  },
});
