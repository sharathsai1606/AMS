// vite.config.js
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    headers: {
      'Content-Security-Policy':
        "default-src 'self'; " +
        "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.paypal.com https://*.paypal.com https://*.paypalobjects.com; " +
        "style-src 'self' 'unsafe-inline' https://*.paypal.com https://*.paypalobjects.com; " +
        "connect-src 'self' http://localhost:5500 https://*.paypal.com https://*.paypalobjects.com; " +
        "frame-src https://www.paypal.com https://*.paypal.com; " +
        "img-src 'self' data: https://*.paypal.com https://*.paypalobjects.com; " +
        "font-src 'self' https://*.paypal.com https://*.paypalobjects.com;"
    }
  }
});
