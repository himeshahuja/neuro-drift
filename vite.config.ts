import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Served from https://himeshahuja.github.io/neuro-drift/
export default defineConfig({
  base: '/neuro-drift/',
  plugins: [react()],
});
