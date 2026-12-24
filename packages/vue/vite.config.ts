import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import dts from 'vite-plugin-dts';
import { resolve } from 'node:path';

export default defineConfig(({ mode }) => ({
  plugins: [
    vue(),
    ...(mode === 'test'
      ? []
      : [dts({ include: ['src'], entryRoot: 'src', bundleTypes: true, tsconfigPath: './tsconfig.json' })]),
  ],
  build: {
    lib: {
      entry: resolve(import.meta.dirname, 'src/index.ts'),
      name: 'OpenMailBuilderVue',
      formats: ['es'],
      fileName: () => 'openmailbuilder-vue.js',
      cssFileName: 'style',
    },
    rollupOptions: {
      external: ['vue', '@openmailbuilder/core'],
      output: {
        globals: { vue: 'Vue' },
      },
    },
    sourcemap: true,
  },
  test: {
    environment: 'happy-dom',
    globals: false,
    include: ['test/**/*.test.ts'],
    // The component tests mount the whole editor, which is slow on a shared runner.
    testTimeout: 30_000,
    coverage: {
      provider: 'v8' as const,
      include: ['src/**/*.{ts,vue}'],
      thresholds: { lines: 90, functions: 90, branches: 85, statements: 90 },
    },
  },
}));
