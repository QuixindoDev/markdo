import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';

function strictProductionCsp(): Plugin {
  return {
    name: 'strict-production-csp',
    apply: 'build',
    transformIndexHtml(html) {
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        "font-src 'self'",
        "img-src 'self' data: blob:",
        "connect-src 'none'",
        "worker-src 'self' blob:",
        "object-src 'none'",
        "base-uri 'none'",
        "form-action 'none'",
      ].join('; ');
      return html.replace(
        '<meta name="viewport"',
        `<meta http-equiv="Content-Security-Policy" content="${csp}" />\n    <meta name="viewport"`
      );
    },
  };
}

export default defineConfig({
  plugins: [react(), strictProductionCsp()],
  worker: { format: 'es' },
  test: {
    // The app uses the browser build of mammoth (ArrayBuffer input); tests must too.
    alias: { mammoth: 'mammoth/mammoth.browser.js' },
  },
  build: {
    target: 'es2022',
    // Inlined data: fonts would be blocked by the CSP's font-src 'self'.
    assetsInlineLimit: 0,
  },
});
