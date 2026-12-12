import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Los tests usan el código fuente de `modelo`, sin necesidad de compilarlo antes.
  resolve: { alias: { '@light-delay/modelo': fileURLToPath(new URL('./packages/modelo/src/index.ts', import.meta.url)) } },
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'functions/**/*.test.ts'],
    environment: 'node',
  },
});
