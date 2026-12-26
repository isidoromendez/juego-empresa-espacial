// Empaqueta las funciones en un solo archivo con `modelo` y `motor` (y más adelante `contenido`) adentro.
// Firebase sube esta carpeta e instala sus dependencias con npm en la nube, que no conoce los paquetes
// locales del monorepo: por eso van incluidos en el bundle. Solo firebase-* quedan como externos.
import { build } from 'esbuild';

await build({
  entryPoints: ['src/index.ts'],
  outfile: 'lib/index.cjs',
  bundle: true,
  platform: 'node',
  target: 'node22',
  format: 'cjs',
  minify: true,
  sourcemap: true,
  external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*', 'genkit', '@genkit-ai/*'],
  alias: {
    '@light-delay/comun': '../packages/comun/src/index.ts',
    '@light-delay/personas': '../packages/personas/src/index.ts',
    '@light-delay/organizaciones': '../packages/organizaciones/src/index.ts',
    '@light-delay/activos': '../packages/activos/src/index.ts',
    '@light-delay/contrato': '../packages/contrato/src/index.ts',
    '@light-delay/modelo': '../packages/modelo/src/index.ts',
    '@light-delay/motor': '../packages/motor/src/index.ts',
  },
  logLevel: 'info',
});
