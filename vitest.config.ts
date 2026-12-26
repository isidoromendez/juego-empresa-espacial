import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  // Los tests usan el código fuente de `modelo` y `motor`, sin necesidad de compilarlo antes.
  resolve: {
    alias: {
      '@light-delay/comun': fileURLToPath(new URL('./packages/comun/src/index.ts', import.meta.url)),
      '@light-delay/personas': fileURLToPath(new URL('./packages/personas/src/index.ts', import.meta.url)),
      '@light-delay/organizaciones': fileURLToPath(new URL('./packages/organizaciones/src/index.ts', import.meta.url)),
      '@light-delay/activos': fileURLToPath(new URL('./packages/activos/src/index.ts', import.meta.url)),
      '@light-delay/contrato': fileURLToPath(new URL('./packages/contrato/src/index.ts', import.meta.url)),
      '@light-delay/modelo': fileURLToPath(new URL('./packages/modelo/src/index.ts', import.meta.url)),
      '@light-delay/motor': fileURLToPath(new URL('./packages/motor/src/motorDePrueba.ts', import.meta.url)),
    },
  },
  test: {
    include: ['packages/**/*.test.ts', 'apps/**/*.test.ts', 'functions/**/*.test.ts'],
    environment: 'node',
  },
});
