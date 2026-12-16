import { defineConfig, type Plugin } from 'vite';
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
  build: {
    target: 'es2022',
    // Inlined data: fonts would be blocked by the CSP's font-src 'self'.
    assetsInlineLimit: 0,
  },
});
