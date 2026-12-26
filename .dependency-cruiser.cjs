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
      from: { path: '^packages/(motor|modelo|contrato|comun|personas|organizaciones)/src' },
      to: { path: FIREBASE },
    },
    {
      name: 'motor-y-modelo-sin-funciones-ni-pwa',
      comment: 'El motor y el modelo no importan nada de functions ni de la PWA.',
      severity: 'error',
      from: { path: '^packages/(motor|modelo|contrato|comun|personas|organizaciones)/src' },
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
      name: 'juego-no-importa-personas',
      comment:
        'El motor del juego no importa código del proveedor de personas (solo el contrato). Terminada la deuda de la etapa 2 (docs/arquitectura-miembros-y-modelos.md, 15.2).',
      severity: 'error',
      from: {
        path: '^packages/motor/src',
      },
      to: { path: '^packages/(personas|organizaciones)/' },
    },
    {
      name: 'comun-sin-dependencias',
      comment: 'La biblioteca común no depende de ningún otro paquete del repo.',
      severity: 'error',
      from: { path: '^packages/comun/src' },
      to: { path: '^packages/(motor|modelo|contrato|personas|organizaciones)/' },
    },
    {
      name: 'personas-no-importa-el-juego',
      comment: 'El proveedor de personas no conoce el módulo del juego ni el contrato con la PWA: solo el contrato entre módulos y la biblioteca común.',
      severity: 'error',
      from: { path: '^packages/personas/src' },
      to: { path: '^packages/(motor|modelo|organizaciones)/' },
    },
    {
      name: 'organizaciones-no-importa-el-juego',
      comment: 'El proveedor de organizaciones no conoce el juego ni el proveedor de personas: solo el contrato y la biblioteca común.',
      severity: 'error',
      from: { path: '^packages/organizaciones/src' },
      to: { path: '^packages/(motor|modelo|personas)/' },
    },
    {
      name: 'contrato-sin-comun-ni-personas',
      comment: 'El contrato no depende de ningún otro paquete del repo.',
      severity: 'error',
      from: { path: '^packages/contrato/src' },
      to: { path: '^packages/(comun|personas|organizaciones)/' },
    },
    {
      name: 'aplicacion-sin-detalles',
      comment: 'Los casos de uso hablan con puertos, no con adaptadores, entrada ni Firebase.',
      severity: 'error',
      from: { path: '^functions/src/juego/aplicacion' },
      to: { path: ['^functions/src/(juego/adaptadores|entrada)', FIREBASE] },
    },
    {
      name: 'puertos-solo-interfaces',
      comment: 'Los puertos son interfaces: no importan implementaciones ni Firebase.',
      severity: 'error',
      from: { path: '^functions/src/juego/puertos' },
      to: { path: ['^functions/src/juego/(adaptadores|aplicacion)|^functions/src/entrada', FIREBASE] },
    },
    {
      name: 'adaptadores-solo-puertos',
      comment: 'Los adaptadores implementan puertos: no importan casos de uso ni la entrada.',
      severity: 'error',
      from: { path: '^functions/src/juego/adaptadores' },
      to: { path: '^functions/src/(juego/aplicacion|entrada)' },
    },
    {
      name: 'proveedor-aplicacion-sin-adaptadores',
      comment: 'El proveedor de personas: la aplicación habla con puertos, no con adaptadores, Firebase ni nada del juego.',
      severity: 'error',
      from: { path: '^functions/src/personas/aplicacion' },
      to: { path: ['^functions/src/(personas/adaptadores|juego|entrada)', FIREBASE] },
    },
    {
      name: 'proveedor-puertos-solo-interfaces',
      comment: 'Los puertos del proveedor son interfaces: no importan implementaciones ni Firebase.',
      severity: 'error',
      from: { path: '^functions/src/personas/puertos' },
      to: { path: ['^functions/src/(personas/(adaptadores|aplicacion)|juego|entrada)', FIREBASE] },
    },
    {
      name: 'proveedor-adaptadores-solo-puertos',
      comment: 'Los adaptadores del proveedor implementan puertos: no importan la aplicación ni el juego.',
      severity: 'error',
      from: { path: '^functions/src/personas/adaptadores' },
      to: { path: '^functions/src/(personas/aplicacion|juego|entrada)' },
    },
    {
      name: 'proveedor-no-importa-el-juego',
      comment: 'El proveedor no conoce el módulo del juego ni su motor: solo el contrato entre módulos y la biblioteca común.',
      severity: 'error',
      from: { path: '^functions/src/personas' },
      to: { path: ['^functions/src/(juego|entrada)', '^packages/(motor|modelo)/'] },
    },
    {
      name: 'juego-no-importa-el-proveedor',
      comment: 'El juego solo habla con el proveedor a través del contrato; la única pieza que conecta los dos módulos es entrada.',
      severity: 'error',
      from: { path: '^functions/src/juego' },
      to: { path: '^functions/src/personas' },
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
