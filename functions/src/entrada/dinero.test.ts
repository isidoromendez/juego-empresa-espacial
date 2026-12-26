import { describe, expect, it } from 'vitest';
import { ORGANIZACION_BANCO, ORGANIZACION_GOBIERNO, PRESTAMO_INICIAL, TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import { avanzarMundo, crearPartida, guardable, type Nucleo } from '@light-delay/motor';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const MES = 30 * 24 * 3600 * 1000;

function armar() {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const activosRepo = new RepositorioDeActivosEnMemoria();
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(activosRepo));
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  return { base, personas, orgs, activosRepo, repo };
}

const leer = (repo: RepositorioConProveedor) => repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);
const avanzar = (repo: RepositorioConProveedor, hastaMs: number) =>
  repo.transaccion('m1', async (tx) => {
    const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
    const r = avanzarMundo(g.nucleo as unknown as Nucleo, hastaMs);
    await tx.guardar({ nucleo: guardable(r.nucleo), huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: `c${hastaMs}`, respuesta: null, procesadoEn: 0 } });
  });
const totalDelMundo = async ({ orgs, personas }: ReturnType<typeof armar>) =>
  (await orgs.listar('m1')).reduce((s, o) => s + o.caja, 0) + [...personas.cuentas.values()].reduce((s, c) => s + c.saldo, 0);

describe('dinero entre el motor y el proveedor de organizaciones', () => {
  it('al leer por primera vez se genera el mundo económico y la empresa recibe el préstamo del banco', async () => {
    const a = armar();
    const n = await leer(a.repo);
    expect(n.mundo.empresas['e-jugador']!.finanzas.caja).toBe(PRESTAMO_INICIAL);
    expect(n.mundo.transferenciasPendientes).toBeUndefined();
    expect((await a.orgs.listar('m1')).length).toBeGreaterThanOrEqual(17);
    expect((await a.orgs.leer('m1', ORGANIZACION_BANCO))!.caja).toBeGreaterThan(0);
    expect(n.mundo.tasaDeImpuesto).toBe(0.1);
  });

  it('el total de créditos del mundo es siempre el mismo: lo que sale de una cuenta entra en otra', async () => {
    const a = armar();
    await leer(a.repo);
    expect(await totalDelMundo(a)).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
    await avanzar(a.repo, T0 + 4 * MES);
    const n = await leer(a.repo);
    expect(n.mundo.empresas['e-jugador']!.finanzas.caja).toBeLessThan(PRESTAMO_INICIAL);
    expect(await totalDelMundo(a)).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
  });

  it('los pagos llegan a quien corresponde: el gobierno cobra impuestos y el arrendador el alquiler', async () => {
    const a = armar();
    const antes = (await (async () => { await leer(a.repo); return a.orgs.leer('m1', ORGANIZACION_GOBIERNO); })())!.caja;
    await avanzar(a.repo, T0 + 3 * MES);
    await leer(a.repo);
    expect((await a.orgs.leer('m1', ORGANIZACION_GOBIERNO))!.caja).toBeGreaterThan(antes);
    expect((await a.orgs.leer('m1', 'o-arrendador'))!.caja).toBeGreaterThan(Math.floor(TOTAL_DE_CREDITOS_DEL_MUNDO * 0.03));
    expect([...a.personas.cuentas.values()].some((c) => c.saldo > 0)).toBe(true);
  });

  it('leer dos veces no repite nada: las transferencias son idempotentes', async () => {
    const a = armar();
    await leer(a.repo);
    await avanzar(a.repo, T0 + 2 * MES);
    const uno = (await leer(a.repo)).mundo.empresas['e-jugador']!.finanzas.caja;
    const dos = (await leer(a.repo)).mundo.empresas['e-jugador']!.finanzas.caja;
    expect(dos).toBe(uno);
    expect(await totalDelMundo(a)).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
  });
});

describe('activos entre el motor y el proveedor de activos', () => {
  it('al leer, la nave del jugador trae su ficha física y es del arrendador en el proveedor', async () => {
    const a = armar();
    const n = await leer(a.repo);
    const nave = n.mundo.activos['a-nave']!;
    expect(nave.unidadId).toBe('u-inicial-e-jugador');
    expect(nave.fisica).toMatchObject({ capacidades: ['propulsion', 'bodega', 'tanque'] });
    expect(nave.fisica!.tanqueKg).toBeGreaterThan(0);
    expect(nave.fisica!.condicion).toBeLessThan(1);
    expect((await a.activosRepo.unidad('m1', 'u-inicial-e-jugador'))!.duenoId).toBe('o-arrendador');
  });
  it('genera las series y unidades del mundo una sola vez', async () => {
    const a = armar();
    await leer(a.repo);
    const n1 = (await a.activosRepo.unidades('m1')).length;
    await leer(a.repo);
    expect((await a.activosRepo.unidades('m1')).length).toBe(n1);
    expect((await a.activosRepo.series('m1')).length).toBeGreaterThanOrEqual(8);
  });
});
