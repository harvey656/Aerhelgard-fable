import { defineConfig } from 'vitest/config';
import preact from '@preact/preset-vite';

// base './' lets the same build run from a web server, from file:// and inside Electron.
// Strict CSP for production builds only (the dev server needs inline scripts for hot reload).
const csp = {
  name: 'csp',
  apply: 'build' as const,
  transformIndexHtml: (html: string) => html.replace('<head>', `<head>
    <meta http-equiv="Content-Security-Policy" content="default-src 'self'; img-src 'self' data: blob:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self' data: blob:; object-src 'none'; base-uri 'none'" />`),
};

export default defineConfig({
  base: './',
  plugins: [preact(), csp],
  build: { target: 'es2022', sourcemap: true },
  test: { environment: 'node', include: ['tests/**/*.test.ts'] },
});
