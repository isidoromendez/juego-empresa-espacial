import { describe, expect, it } from 'vitest';
import { guardable, crearPartida } from '@light-delay/motor';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDeOrganizaciones, RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { aplicarPerilla } from '../organizaciones/aplicacion/perillas.js';
import { pedirPrestamo } from '../organizaciones/aplicacion/banco.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');

async function mundo() {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const prov = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const proveedor = proveedorDeOrganizaciones(orgs, personas);
  const repo = new RepositorioConProveedor(base, personas, () => T0, prov, proveedor, new ProveedorDeActivos(new RepositorioDeActivosEnMemoria()));
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  await repo.transaccion('m1', async (tx) => tx.leerNucleo()); // crea el mundo económico
  const suelo = async () => (await orgs.listar('m1')).reduce((s, o) => s + o.caja, 0);
  return { orgs, proveedor: new ProveedorDeOrganizaciones(orgs, { mover: () => Promise.resolve('sin-saldo' as const) }), suelo };
}

describe('perillas del administrador', () => {
  it('el gasto del gobierno reparte plata sin crear ni destruir créditos, y repetir la misma acción no la duplica', async () => {
    const m = await mundo();
    const antes = await m.suelo();
    const gob = (await m.orgs.leer('m1', 'o-gobierno'))!.caja;
    const texto = await aplicarPerilla(m.proveedor, 'm1', { tipo: 'gasto-publico', monto: 10_000 }, T0, 'a1');
    expect(texto).toContain('gastó');
    expect(await m.suelo()).toBe(antes);
    expect((await m.orgs.leer('m1', 'o-gobierno'))!.caja).toBe(gob - 10_000);
    await aplicarPerilla(m.proveedor, 'm1', { tipo: 'gasto-publico', monto: 10_000 }, T0, 'a1');
    expect((await m.orgs.leer('m1', 'o-gobierno'))!.caja).toBe(gob - 10_000);
  });

  it('no gasta más de lo que tiene el origen', async () => {
    const m = await mundo();
    const cons = (await m.orgs.listar('m1')).find((o) => o.funcion === 'consumo-final')!;
    const antes = await m.suelo();
    const texto = await aplicarPerilla(m.proveedor, 'm1', { tipo: 'consumo-final', monto: cons.caja * 10 }, T0, 'a2');
    expect(texto).toContain('eso era lo que había');
    expect((await m.orgs.leer('m1', cons.id))!.caja).toBe(0);
    expect(await m.suelo()).toBe(antes);
  });

  it('la tasa del banco rige para los préstamos nuevos: si piden menos, se les cobra la del banco', async () => {
    const m = await mundo();
    expect(await aplicarPerilla(m.proveedor, 'm1', { tipo: 'tasa-del-banco', tasaMensual: 0.02 }, T0, 'a3')).toContain('2.00 %');
    expect(await aplicarPerilla(m.proveedor, 'm1', { tipo: 'tasa-del-banco', tasaMensual: 0.9 }, T0, 'a4')).toContain('tiene que estar entre');
    expect(await pedirPrestamo(m.proveedor, { mundoId: 'm1', id: 'p1', empresaId: 'e-jugador', monto: 1000, tasaMensual: 0.005, clausulas: [], gastoMensual: 0, enMs: T0 })).toBe('aplicado');
    const a = (await m.proveedor.acuerdos('m1')).find((x) => x.id === 'acu:p1')!;
    expect(a.tasaMensual).toBe(0.02);
  });
});
