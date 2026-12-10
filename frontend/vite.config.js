import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const proxy = { '/api': 'http://localhost:5050', '/uploads': 'http://localhost:5050' };
export default defineConfig({
  plugins: [react()],
  server: { proxy },
  preview: { proxy },
});
