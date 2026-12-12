// Empaqueta las funciones en un solo archivo con `modelo` (y más adelante `motor` y `contenido`) adentro.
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
  external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'],
  alias: { '@light-delay/modelo': '../packages/modelo/src/index.ts' },
  logLevel: 'info',
});
