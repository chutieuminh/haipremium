import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const proxy = { '/api': 'http://localhost:5050', '/uploads': 'http://localhost:5050' };
export default defineConfig({
  plugins: [react()],
  server: { proxy, headers: { 'Cross-Origin-Opener-Policy': 'same-origin-allow-popups', 'Referrer-Policy': 'no-referrer-when-downgrade' } },
  preview: { proxy },
});
