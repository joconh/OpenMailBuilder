import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';

export default defineConfig(({ mode }) => ({
  base: mode === 'production' ? '/OpenMailBuilder/demo/' : '/',
  plugins: [vue()],
  build: {
    target: 'es2022',
    sourcemap: true,
    rollupOptions: {
      input: ['index.html', 'playground.html'].map((page) =>
        fileURLToPath(new URL(page, import.meta.url)),
      ),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
  preview: {
    host: '127.0.0.1',
    port: 4173,
  },
}));
