import { defineConfig } from 'vite';

export default defineConfig({
  base: './', // относительные пути: сборка работает из любой папки и внутри Capacitor
  server: { host: true, port: 5450 },
  build: { chunkSizeWarningLimit: 900 },
});
