import { describe, expect, it } from 'vitest';
import { conseguirNaveDespierto, guardable, type Nucleo } from '@light-delay/motor';
import { crearPartida as crearPartidaDelProducto } from '../../../packages/motor/src/partida.js';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');

function armar() {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const activosRepo = new RepositorioDeActivosEnMemoria();
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(activosRepo));
  base.crearMundo('m1', guardable(crearPartidaDelProducto({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1', sinNave: true })));
  return { personas, orgs, activosRepo, repo };
}
type A = ReturnType<typeof armar>;
const leer = (a: A) => a.repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);
const cambiar = (a: A, id: string, f: (n: Nucleo) => Nucleo) =>
  a.repo.transaccion('m1', async (tx) => {
    const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
    await tx.guardar({ nucleo: guardable(f(g.nucleo as unknown as Nucleo)), huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: id, respuesta: null, procesadoEn: 0 } });
  });
const plata = async (a: A) => (await a.orgs.listar('m1')).reduce((s, o) => s + o.caja, 0) + [...a.personas.cuentas.values()].reduce((s, c) => s + c.saldo, 0);

describe('conseguir una nave: la empresa nace sin ninguna', () => {
  it('nace sin nave y con ofertas de naves, de astilleros y del arrendador', async () => {
    const a = armar();
    const n = await leer(a);
    expect(Object.values(n.mundo.activos)).toHaveLength(0);
    expect(n.mundo.ofertasDeNaves!.length).toBeGreaterThan(0);
    expect(n.mundo.ofertasDeNaves!.some((o) => o.alquilerMensual)).toBe(true);
    expect(n.mundo.ofertasDeNaves!.length).toBeLessThanOrEqual(8);
  });

  it('alquilar: la nave pasa a la flota, queda un acuerdo vigente con cláusulas, el alquiler se cobra por mes y no se mueve plata', async () => {
    const a = armar();
    const n0 = await leer(a);
    const oferta = n0.mundo.ofertasDeNaves!.find((o) => o.alquilerMensual)!;
    const antes = await plata(a);
    await cambiar(a, 'alquila', (n) => {
      const r = conseguirNaveDespierto(n, 'e-jugador', n.mundo.primerMiembroId!, oferta.unidadId, 'alquilar', ['con revisión antes de entregarla'], T0);
      expect(r.aplicada).toBe(true);
      return r.nucleo;
    });
    const n1 = await leer(a);
    const nave = n1.mundo.activos[`a-${oferta.unidadId}`]!;
    expect(nave).toMatchObject({ empresaId: 'e-jugador', unidadId: oferta.unidadId });
    expect(nave.fisica).toBeDefined();
    expect(n1.mundo.empresas['e-jugador']!.finanzas.alquileres).toContainEqual({ id: `a-${oferta.unidadId}`, mensual: oferta.alquilerMensual });
    const acuerdos = (await a.orgs.acuerdos('m1')).filter((x) => x.tipo !== 'prestamo');
    expect(acuerdos).toHaveLength(1);
    expect(acuerdos[0]).toMatchObject({ tipo: 'alquiler-de-activo', estado: 'vigente', empresaId: 'e-jugador', clausulas: ['con revisión antes de entregarla'] });
    expect(await plata(a)).toBe(antes);
    expect((await a.activosRepo.unidad('m1', oferta.unidadId))!.duenoId).not.toBe('e-jugador');
    // Leer de nuevo no repite nada.
    await leer(a);
    expect((await a.orgs.acuerdos('m1')).filter((x) => x.tipo !== 'prestamo')).toHaveLength(1);
    expect(n1.mundo.ofertasDeNaves!.some((o) => o.unidadId === oferta.unidadId)).toBe(false);
  });

  it('comprar: paga el precio más el impuesto, la plata se conserva y la nave pasa a ser de la empresa; una sola vez', async () => {
    const a = armar();
    const n0 = await leer(a);
    const caja0 = n0.mundo.empresas['e-jugador']!.finanzas.caja;
    const oferta = [...n0.mundo.ofertasDeNaves!].filter((o) => o.precio * 1.1 <= caja0).sort((x, y) => x.precio - y.precio)[0];
    if (!oferta) throw new Error('ninguna nave alcanza con el préstamo inicial');
    const antes = await plata(a);
    await cambiar(a, 'compra', (n) => {
      const r = conseguirNaveDespierto(n, 'e-jugador', n.mundo.primerMiembroId!, oferta.unidadId, 'comprar', [], T0);
      expect(r.aplicada).toBe(true);
      return r.nucleo;
    });
    const n1 = await leer(a);
    expect(n1.mundo.activos[`a-${oferta.unidadId}`]).toBeDefined();
    expect((await a.activosRepo.unidad('m1', oferta.unidadId))!.duenoId).toBe('e-jugador');
    expect(n1.mundo.empresas['e-jugador']!.finanzas.caja).toBeLessThan(caja0 - oferta.precio + 1);
    expect(await plata(a)).toBe(antes);
    const caja1 = n1.mundo.empresas['e-jugador']!.finanzas.caja;
    await leer(a);
    expect((await leer(a)).mundo.empresas['e-jugador']!.finanzas.caja).toBe(caja1);
    expect((await a.orgs.acuerdos('m1')).filter((x) => x.tipo !== 'prestamo')).toHaveLength(1);
  });

  it('el motor no acepta lo que no se ofrece ni un modo inventado', async () => {
    const a = armar();
    const n = await leer(a);
    const mi = n.mundo.primerMiembroId!;
    expect(conseguirNaveDespierto(n, 'e-jugador', mi, 'u-inexistente', 'comprar', [], T0).aplicada).toBe(false);
    expect(conseguirNaveDespierto(n, 'e-jugador', mi, n.mundo.ofertasDeNaves![0]!.unidadId, 'regalar', [], T0).aplicada).toBe(false);
  });
});
