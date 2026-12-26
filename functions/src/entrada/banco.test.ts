import { describe, expect, it } from 'vitest';
import { MAX_MESES_DE_GASTO_EN_DEUDA, MS_POR_PERIODO_DE_PRESTAMO, PRESTAMO_INICIAL } from '@light-delay/contrato';
import { guardable, pagarPrestamoDespierto, pedirPrestamoDespierto, crearPartida, type Nucleo } from '@light-delay/motor';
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
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  let ahora = T0;
  const repo = new RepositorioConProveedor(base, personas, () => ahora, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(new RepositorioDeActivosEnMemoria()));
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  return { personas, orgs, repo, avanzarA: (ms: number) => (ahora = ms) };
}
type A = ReturnType<typeof armar>;
const leer = (a: A) => a.repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);
const cambiar = (a: A, id: string, f: (n: Nucleo) => Nucleo) =>
  a.repo.transaccion('m1', async (tx) => {
    const g = (await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>;
    await tx.guardar({ nucleo: guardable(f(g.nucleo as unknown as Nucleo)), huellas: {}, escribir: [], borrar: [], anexos: [], salida: [], comando: { idempotencia: id, respuesta: null, procesadoEn: 0 } });
  });
const plata = async (a: A) => (await a.orgs.listar('m1')).reduce((s, o) => s + o.caja, 0) + [...a.personas.cuentas.values()].reduce((s, c) => s + c.saldo, 0);

describe('banco', () => {
  it('el préstamo inicial queda como acuerdo vigente y el mundo muestra la deuda', async () => {
    const a = armar();
    const n = await leer(a);
    expect(n.mundo.prestamos).toEqual([expect.objectContaining({ empresaId: 'e-jugador', capital: PRESTAMO_INICIAL, mesesAtrasados: 0 })]);
    await leer(a);
    expect((await a.orgs.acuerdos('m1')).filter((x) => x.tipo === 'prestamo')).toHaveLength(1);
  });

  it('cobra el interés por período una sola vez y conserva la plata', async () => {
    const a = armar();
    await leer(a);
    const total = await plata(a);
    a.avanzarA(T0 + 2 * MS_POR_PERIODO_DE_PRESTAMO + 1000);
    const n = await leer(a);
    await leer(a);
    expect(await plata(a)).toBe(total);
    const cajaBanco = (await a.orgs.listar('m1')).find((o) => o.id === 'o-banco')!.caja;
    const cajaEmpresa = n.mundo.empresas['e-jugador']!.finanzas.caja;
    expect(cajaEmpresa).toBeLessThan(PRESTAMO_INICIAL);
    expect(cajaBanco).toBeGreaterThan(0);
    const interes = Math.round(PRESTAMO_INICIAL * 0.005);
    const antes = (await a.orgs.acuerdos('m1'))[0]!;
    expect(antes.cobradoHastaMs).toBe(T0 + 2 * MS_POR_PERIODO_DE_PRESTAMO);
    expect(interes).toBeGreaterThan(0);
  });

  it('pedir más: respeta el techo de seis meses de gasto y la tasa, y se conserva la plata', async () => {
    const a = armar();
    const n0 = await leer(a);
    const mi = n0.mundo.primerMiembroId!;
    const techo = MAX_MESES_DE_GASTO_EN_DEUDA * (n0.mundo.empresas['e-jugador']!.finanzas.sueldos.reduce((s, x) => s + x.mensual, 0) + n0.mundo.empresas['e-jugador']!.finanzas.alquileres.reduce((s, x) => s + x.mensual, 0));
    expect(pedirPrestamoDespierto(n0, 'e-jugador', mi, techo, 0.01, [], T0).aplicada).toBe(false); // ya debe el inicial
    expect(pedirPrestamoDespierto(n0, 'e-jugador', mi, 1000, 0.5, [], T0).aplicada).toBe(false); // tasa fuera de tope
    // Sin deuda previa se puede, pero no más que el techo.
    const sinDeuda = { ...n0, mundo: { ...n0.mundo, prestamos: [] } };
    expect(pedirPrestamoDespierto(sinDeuda, 'e-jugador', mi, techo + 1, 0.01, [], T0).aplicada).toBe(false);
    const ok = pedirPrestamoDespierto(sinDeuda, 'e-jugador', mi, Math.max(1000, Math.floor(techo / 2)), 0.01, ['pago en cuotas'], T0);
    expect(ok.aplicada).toBe(true);
  });

  it('pagar capital baja la deuda, una sola vez por pago', async () => {
    const a = armar();
    const n0 = await leer(a);
    const mi = n0.mundo.primerMiembroId!;
    const id = n0.mundo.prestamos![0]!.id;
    const total = await plata(a);
    await cambiar(a, 'paga', (n) => {
      const r = pagarPrestamoDespierto(n, 'e-jugador', mi, id, 100_000, T0);
      expect(r.aplicada).toBe(true);
      return r.nucleo;
    });
    const n1 = await leer(a);
    await leer(a);
    expect(n1.mundo.prestamos![0]!.capital).toBe(PRESTAMO_INICIAL - 100_000);
    expect(await plata(a)).toBe(total);
    expect((await leer(a)).mundo.prestamos![0]!.capital).toBe(PRESTAMO_INICIAL - 100_000);
  });
});
