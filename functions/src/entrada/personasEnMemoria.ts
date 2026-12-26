/**
 * Armado de pruebas: un mundo cuyas personas viven en un proveedor en memoria (con su modelo de lenguaje sobre un
 * `ModeloIA` falso), conectado al juego como en producción. Solo para tests de las simulaciones largas.
 */
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import type { ModeloIA } from '../juego/puertos/modeloIA.js';
import type { RepositorioMundo } from '../juego/puertos/repositorioMundo.js';
import { despertadorDelProveedor, proveedorDePersonas, reflexionadorDelProveedor } from './despertadorDelProveedor.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

export function conProveedorEnMemoria(base: RepositorioMundo, modelo: ModeloIA, ahora: () => number) {
  const personas = new RepositorioDePersonasEnMemoria();
  return {
    personas,
    repositorio: new RepositorioConProveedor(base as never, personas, ahora, proveedorDePersonas(personas, modelo, ahora), proveedorDeOrganizaciones(new RepositorioDeOrganizacionesEnMemoria(), personas), new ProveedorDeActivos(new RepositorioDeActivosEnMemoria())),
    despertador: despertadorDelProveedor(personas, modelo, ahora),
    reflexionador: reflexionadorDelProveedor(personas, modelo, ahora),
  };
}
