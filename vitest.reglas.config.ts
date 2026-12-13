import { defineConfig } from 'vitest/config';

// Pruebas de las reglas de Firestore: necesitan el emulador (`npm run test:reglas`).
export default defineConfig({
  test: { include: ['reglas/**/*.test.ts'], environment: 'node', fileParallelism: false },
});
