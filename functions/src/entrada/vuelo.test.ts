import { describe, expect, it } from 'vitest';
import { TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import { aceptarPedido, avanzarMundo, cargarCombustibleDespierto, crearPartida, guardable, origenDe, pedidosDe, type Nucleo } from '@light-delay/motor';
import { textoDelPedido } from '../juego/aplicacion/accionesDelMundo.js';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;

function armar() {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const activosRepo = new RepositorioDeActivosEnMemoria();
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(activosRepo));
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  return { personas, orgs, activosRepo, repo };
}
type A = ReturnType<typeof armar>;
const leer = (a: A) => a.repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);
/** Lee el mundo, aplica un cambio puro sobre el núcleo y lo guarda (como hace un comando). */
const cambiar = (a: A, id: string, f: (n: Nucleo) => Nucleo) =>
  a.repo.transaccion('m1', async (tx) => {
    const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
    const r = f(g.nucleo as unknown as Nucleo);
    await tx.guardar({ nucleo: guardable(r), huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: id, respuesta: null, procesadoEn: 0 } });
  });
const plata = async (a: A) => (await a.orgs.listar('m1')).reduce((s, o) => s + o.caja, 0) + [...a.personas.cuentas.values()].reduce((s, c) => s + c.saldo, 0);
const combustible = async (a: A) => (await a.activosRepo.unidades('m1')).reduce((s, u) => s + u.combustibleKg + (u.reservaKg ?? 0), 0);

/** Avanza hasta que haya un pedido abierto que sale de la Tierra y lo acepta con la nave y el piloto de la empresa. */
async function aceptarUnPedido(a: A): Promise<{ pedidoId: string; naveId: string; llegadaMs: number }> {
  let r!: { pedidoId: string; naveId: string; llegadaMs: number };
  for (let t = T0 + 6 * HORA; t < T0 + 10 * 24 * HORA; t += 6 * HORA) {
    let hecho = false;
    await cambiar(a, `acepta-${t}`, (n) => {
      const x = avanzarMundo(n, t).nucleo;
      const p = Object.values(pedidosDe(x.mundo)).find((q) => q.estado === 'abierto' && origenDe(q) === 'tierra');
      if (!p) return x;
      const nave = Object.values(x.mundo.activos).find((q) => q.empresaId === 'e-jugador')!;
      const piloto = Object.values(x.mundo.personas).find((q) => q.empresaId === 'e-jugador' && q.puesto === 'Piloto')!.id;
      const acep = aceptarPedido(x, 'e-jugador', p.id, nave.id, piloto, t);
      r = { pedidoId: p.id, naveId: nave.id, llegadaMs: acep.llegadaMs };
      hecho = true;
      return acep.nucleo;
    });
    if (hecho) return r;
  }
  throw new Error('no llegó ningún pedido');
}

describe('vuelo y combustible entre el motor y los proveedores', () => {
  it('la nave sale con el tanque lleno, gasta lo que el vuelo exige y el quemado queda en el proveedor una sola vez', async () => {
    const a = armar();
    const n0 = await leer(a);
    const lleno = n0.mundo.activos['a-nave']!.fisica!.tanqueKg;
    expect(n0.mundo.activos['a-nave']!.fisica!.combustibleKg).toBe(lleno);
    const v = await aceptarUnPedido(a);
    const n1 = await leer(a);
    const quemado = lleno - n1.mundo.activos[v.naveId]!.fisica!.combustibleKg;
    expect(quemado).toBeGreaterThan(10_000);
    expect(n1.mundo.operacionesDeActivosPendientes).toBeUndefined(); // ya se llevó al proveedor
    await leer(a);
    await leer(a);
    expect(lleno - (await leer(a)).mundo.activos[v.naveId]!.fisica!.combustibleKg).toBe(quemado); // leer de nuevo no quema otra vez
  });

  it('cargar combustible: la estación vende, la empresa paga con impuesto y se conservan la plata y el combustible', async () => {
    const a = armar();
    const v = await aceptarUnPedido(a);
    const n = await leer(a);
    const antes = { caja: n.mundo.empresas['e-jugador']!.finanzas.caja, plata: await plata(a), comb: await combustible(a), tanque: n.mundo.activos[v.naveId]!.fisica!.combustibleKg };
    const miembro = Object.values(n.mundo.personas).find((q) => q.empresaId === 'e-jugador' && !q.candidatura)!.id;
    // La nave está viajando: no se puede cargar. Después de llegar y volver a la Tierra sí.
    expect(cargarCombustibleDespierto(n, 'e-jugador', miembro, v.naveId, 1_000, T0).aplicada).toBe(false);
    await cambiar(a, 'avanza', (x) => avanzarMundo(x, v.llegadaMs + 4 * 24 * HORA).nucleo);
    const en = await leer(a);
    const nave = en.mundo.activos[v.naveId]!;
    expect(['en-tierra', 'en-luna']).toContain(nave.estado);
    const lugar = nave.fisica!.tanqueKg - nave.fisica!.combustibleKg;
    const kg = Math.floor(Math.min(lugar, 10_000));
    expect(kg).toBeGreaterThan(0);
    const cajaAntes = en.mundo.empresas['e-jugador']!.finanzas.caja;
    const combAntes = nave.fisica!.combustibleKg;
    const totalPlataAntes = await plata(a);
    const totalCombAntes = await combustible(a);
    await cambiar(a, 'carga', (x) => {
      const r = cargarCombustibleDespierto(x, 'e-jugador', miembro, v.naveId, kg, v.llegadaMs + 5 * 24 * HORA);
      expect(r.aplicada).toBe(true);
      return r.nucleo;
    });
    const des = await leer(a);
    expect(des.mundo.activos[v.naveId]!.fisica!.combustibleKg).toBe(combAntes + kg);
    expect(des.mundo.empresas['e-jugador']!.finanzas.caja).toBeLessThan(cajaAntes);
    expect(des.mundo.operacionesDeActivosPendientes).toBeUndefined();
    expect(await plata(a)).toBe(totalPlataAntes);
    expect(totalPlataAntes).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
    // El combustible total solo cambió por lo que produjeron los productores desde su reserva (no se crea ni se pierde).
    expect(await combustible(a)).toBe(totalCombAntes);
    expect(antes.comb).toBeGreaterThan(0);
    // Repetir lecturas no vuelve a cobrar.
    await leer(a);
    expect((await leer(a)).mundo.empresas['e-jugador']!.finanzas.caja).toBe(des.mundo.empresas['e-jugador']!.finanzas.caja);
  });

  it('al ofrecerle un pedido, el miembro ya ve lo que gastaría el vuelo (la calculadora de salidas)', async () => {
    const a = armar();
    await leer(a);
    let texto = '';
    for (let t = T0 + 6 * HORA; t < T0 + 10 * 24 * HORA && !texto; t += 6 * HORA) {
      await cambiar(a, `mira-${t}`, (n) => {
        const x = avanzarMundo(n, t).nucleo;
        const p = Object.values(pedidosDe(x.mundo)).find((q) => q.estado === 'abierto' && origenDe(q) === 'tierra');
        if (p) texto = textoDelPedido(x, p.id);
        return x;
      });
    }
    expect(texto).toMatch(/calculadora de salidas/);
    expect(texto).toMatch(/kg de combustible/);
  });
});
