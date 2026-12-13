import { defineConfig } from 'vitest/config';

// Pruebas de reglas y de integración con Firestore: necesitan el emulador (`npm run test:reglas`).
export default defineConfig({
  test: { include: ['reglas/**/*.test.ts', 'functions/**/*.emulador.ts'], environment: 'node', fileParallelism: false },
});
