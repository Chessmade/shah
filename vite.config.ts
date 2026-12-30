import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Относительные пути: сборку можно положить в любую папку хостинга.
  base: './',
  server: { port: 5173, strictPort: true },
  // Запас по времени: на GitHub те же тесты с движком идут медленнее, чем дома.
  test: { include: ['tests/**/*.test.ts'], testTimeout: 180_000 },
});
