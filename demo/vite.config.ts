import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The demo imports the library source directly, so it never needs a build of
// the package and always shows the current code.
export default defineConfig({
  base: '/react-money-ui/',
  plugins: [react()],
  resolve: {
    alias: {
      'react-money-ui': fileURLToPath(new URL('../src/index.ts', import.meta.url)),
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
