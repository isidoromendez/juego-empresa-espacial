// Test de arquitectura (docs/arquitectura-backend.md, sección 3). Rompe CI si alguien viola las capas.
// Regla de dependencias: entrada → aplicacion → (motor, puertos); adaptadores → puertos.
const FIREBASE = '(^|/)node_modules/(firebase|firebase-admin|firebase-functions|@firebase|@google-cloud)(/|$)';

/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: 'sin-ciclos',
      comment: 'Nada de dependencias circulares.',
      severity: 'error',
      from: {},
      to: { circular: true },
    },
    {
      name: 'motor-y-modelo-sin-firebase',
      comment: 'El motor y el modelo son puros: no importan Firebase.',
      severity: 'error',
      from: { path: '^packages/(motor|modelo|contrato)/src' },
      to: { path: FIREBASE },
    },
    {
      name: 'motor-y-modelo-sin-funciones-ni-pwa',
      comment: 'El motor y el modelo no importan nada de functions ni de la PWA.',
      severity: 'error',
      from: { path: '^packages/(motor|modelo|contrato)/src' },
      to: { path: '^(functions|apps)/' },
    },
    {
      name: 'motor-no-importa-modelo',
      comment: 'El motor no depende del contrato con la PWA: es el modelo el que se apoya en el dominio, nunca al revés.',
      severity: 'error',
      from: { path: '^packages/motor/src' },
      to: { path: '^packages/modelo/' },
    },
    {
      name: 'contrato-sin-dependencias',
      comment: 'El contrato es la única frontera entre los dos módulos: no depende de ningún otro paquete del repo.',
      severity: 'error',
      from: { path: '^packages/contrato/src' },
      to: { path: '^packages/(motor|modelo)/' },
    },
    {
      name: 'modelo-no-importa-contrato-del-proveedor',
      comment: 'El contrato con la PWA y el contrato del proveedor son dos cosas distintas.',
      severity: 'error',
      from: { path: '^packages/modelo/src' },
      to: { path: '^packages/contrato/' },
    },
    {
      name: 'aplicacion-sin-detalles',
      comment: 'Los casos de uso hablan con puertos, no con adaptadores, entrada ni Firebase.',
      severity: 'error',
      from: { path: '^functions/src/aplicacion' },
      to: { path: ['^functions/src/(adaptadores|entrada)', FIREBASE] },
    },
    {
      name: 'puertos-solo-interfaces',
      comment: 'Los puertos son interfaces: no importan implementaciones ni Firebase.',
      severity: 'error',
      from: { path: '^functions/src/puertos' },
      to: { path: ['^functions/src/(adaptadores|entrada|aplicacion)', FIREBASE] },
    },
    {
      name: 'adaptadores-solo-puertos',
      comment: 'Los adaptadores implementan puertos: no importan casos de uso ni la entrada.',
      severity: 'error',
      from: { path: '^functions/src/adaptadores' },
      to: { path: '^functions/src/(aplicacion|entrada)' },
    },
    {
      name: 'pwa-sin-servidor',
      comment: 'La PWA solo conoce el contrato (modelo), nunca el código del servidor.',
      severity: 'error',
      from: { path: '^apps/pwa/src' },
      to: { path: '^functions/' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '\\.test\\.ts$' },
    tsConfig: { fileName: 'tsconfig.base.json' },
    tsPreCompilationDeps: true,
    enhancedResolveOptions: { extensions: ['.ts', '.tsx', '.js'], mainFields: ['module', 'main', 'types'] },
  },
};
