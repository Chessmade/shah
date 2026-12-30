import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Относительные пути: сборку можно положить в любую папку хостинга.
  base: './',
  server: { port: 5173, strictPort: true },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 },
});
