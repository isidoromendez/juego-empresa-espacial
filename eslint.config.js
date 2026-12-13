import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/lib/**', '.dependency-cruiser.cjs', '**/node_modules/**', '**/coverage/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  // El service worker corre fuera de la página: `self` es su global.
  { files: ['apps/pwa/src/sw.js'], languageOptions: { globals: { self: 'readonly', URL: 'readonly' } } },
  {
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
);
