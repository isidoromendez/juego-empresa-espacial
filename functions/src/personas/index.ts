export { ProveedorDePersonas, PersonaInexistente, PersonaTerminada, DemasiadosDespertares, type DependenciasDelProveedor } from './aplicacion/proveedor.js';
export type { RepositorioDePersonas, RegistroDeDespertar } from './puertos/repositorioDePersonas.js';
export type { ModeloDeLenguaje } from './puertos/modeloDeLenguaje.js';
export { RepositorioDePersonasEnMemoria } from './adaptadores/memoria/repositorioEnMemoria.js';
export { RepositorioDePersonasFirestore } from './adaptadores/firestore/repositorioFirestore.js';
