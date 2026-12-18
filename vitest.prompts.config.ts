import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Prueba de los prompts contra el modelo REAL (Gemini). Necesita GEMINI_API_KEY; sin ella, se saltea.
// Se corre a mano o desde el workflow `probar-prompts` (`npm run test:prompts`). Nunca en el CI de cada PR: cuesta plata.
export default defineConfig({
  resolve: {
    alias: {
      '@light-delay/modelo': fileURLToPath(new URL('./packages/modelo/src/index.ts', import.meta.url)),
      '@light-delay/motor': fileURLToPath(new URL('./packages/motor/src/index.ts', import.meta.url)),
    },
  },
  test: { include: ['functions/prompts/**/*.prompt.ts'], environment: 'node', fileParallelism: false, testTimeout: 120_000, hookTimeout: 120_000 },
});
