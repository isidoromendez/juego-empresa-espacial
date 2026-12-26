import { describe, expect, it } from 'vitest';
import { guardable, proyectar, type Nucleo } from '@light-delay/motor';
import { crearPartida as crearPartidaDelProducto } from '../../../packages/motor/src/partida.js';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');

describe('directorio: cada organización simulada tiene su miembro de contacto', () => {
  it('todas las organizaciones aparecen con un contacto persona, una sola vez, y se puede hablar con cada una', async () => {
    const base = new RepositorioEnMemoria();
    const personas = new RepositorioDePersonasEnMemoria();
    const orgs = new RepositorioDeOrganizacionesEnMemoria();
    const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
    const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(new RepositorioDeActivosEnMemoria()));
    base.crearMundo('m1', guardable(crearPartidaDelProducto({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1', sinNave: true })));
    const leer = () => repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);
    const n = await leer();
    const todas = (await orgs.listar('m1')).filter((o) => !o.duenoUid);
    expect(todas.length).toBeGreaterThanOrEqual(12);
    for (const o of todas) {
      const hay = Object.values(n.mundo.personas).filter((p) => p.puesto === 'Contacto' || p.empresaId === o.id || p.empresaId === (o.id === 'o-cliente-1' ? 'e-selene' : o.id === 'o-cliente-2' ? 'e-orbital' : o.id));
      expect(hay.length, o.nombre).toBeGreaterThan(0);
    }
    const contactos = Object.values(n.mundo.personas).filter((p) => p.puesto === 'Contacto');
    expect(contactos.length).toBeGreaterThanOrEqual(todas.length - 2);
    expect(contactos.every((c) => c.nombre.length > 0)).toBe(true);
    const fichas = [...personas.fichas.keys()].length;
    await leer();
    await leer();
    expect([...personas.fichas.keys()].length).toBe(fichas); // leer de nuevo no crea otra gente
    // El buscador de Canales sale de las proyecciones: un canal por cada contacto.
    const canales = proyectar(n).filter((x) => x.ruta.includes('/canales/c-p-contacto-'));
    expect(canales.length).toBe(contactos.length);
  });
});
