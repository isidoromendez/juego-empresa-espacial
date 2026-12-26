import { describe, expect, it } from 'vitest';
import { TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import { diaDe, imprevistosNaturalesDelDia, producido } from '@light-delay/activos';
import { guardable, type Nucleo } from '@light-delay/motor';
import { crearPartida } from '../../../packages/motor/src/partida.js';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria, forzarImprevisto } from '../activos/index.js';
import { tableroEconomico } from '../organizaciones/aplicacion/tablero.js';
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
  const activos = new ProveedorDeActivos(new RepositorioDeActivosEnMemoria());
  const repo = new RepositorioConProveedor(base, personas, () => ahora, proveedor, proveedorDeOrganizaciones(orgs, personas), activos);
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  return { personas, orgs, repo, activos, avanzarA: (ms: number) => (ahora = ms) };
}
type A = ReturnType<typeof armar>;
const leer = (a: A) => a.repo.transaccion('m1', async (tx) => ((await tx.leerNucleo())!.guardado as ReturnType<typeof guardable>).nucleo as unknown as Nucleo);

describe('imprevistos y tablero', () => {
  it('forzar una falla baja la condición de la nave, una sola vez por id, y la plata no se toca', async () => {
    const a = armar();
    await leer(a);
    const series0 = await a.activos.series('m1');
    const nave = (await a.activos.unidades('m1')).find((u) => series0.find((x) => x.id === u.serieId)?.capacidades.includes('propulsion'))!;
    const antes = nave.condicion;
    const t = await tableroEconomico(await a.orgs.listar('m1'));
    expect(t.conservado).toBe(true);
    const r = await forzarImprevisto(a.activos, 'm1', { tipo: 'falla-de-componente', empresaId: nave.duenoId, ahoraMs: T0 });
    expect(r.toLowerCase()).toContain('falla');
    const despues = (await a.activos.unidades('m1')).find((u) => u.id === nave.id)!;
    expect(despues.condicion).toBeLessThan(antes);
    expect(await a.activos.imprevisto('m1', { id: `imp:forzado:falla-de-componente:${T0}:${nave.id}`, tipo: 'falla-de-componente', unidadId: nave.id, enMs: T0 })).toBeUndefined();
    expect(tableroEconomico(await a.orgs.listar('m1')).total).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
  });

  it('la escasez reduce lo que produce un productor durante la ventana', async () => {
    const a = armar();
    await leer(a);
    const unidades = await a.activos.unidades('m1');
    const series = await a.activos.series('m1');
    const prod = unidades.find((u) => series.find((s) => s.id === u.serieId)?.capacidades.includes('produccion'))!;
    const serie = series.find((s) => s.id === prod.serieId)!;
    const sinEscasez = producido({ serie, unidad: { ...prod, produccionAlMs: T0, combustibleKg: 0, reservaKg: 1e9 }, ahoraMs: T0 + 5 * 86_400_000 });
    await forzarImprevisto(a.activos, 'm1', { tipo: 'escasez-de-combustible', empresaId: 'e-jugador', ahoraMs: T0 });
    const conEscasez = (await a.activos.unidades('m1')).find((u) => u.id === prod.id)!;
    expect(producido({ serie, unidad: { ...conEscasez, produccionAlMs: T0, combustibleKg: 0, reservaKg: 1e9 }, ahoraMs: T0 + 5 * 86_400_000 })).toBeLessThan(sinEscasez);
  });

  it('los imprevistos naturales son determinísticos y no se repiten al releer', async () => {
    expect(imprevistosNaturalesDelDia(7, 20_000)).toEqual(imprevistosNaturalesDelDia(7, 20_000));
    const dias = Array.from({ length: 400 }, (_, i) => imprevistosNaturalesDelDia(7, 20_000 + i)).flat();
    expect(dias.length).toBeGreaterThan(0);
    expect(dias.length).toBeLessThan(400 * 3 * 0.2);
    const a = armar();
    await leer(a);
    a.avanzarA(T0 + 60 * 86_400_000);
    await leer(a);
    const c1 = (await a.activos.unidades('m1')).map((u) => `${u.id}:${u.condicion}`).join();
    await leer(a);
    expect((await a.activos.unidades('m1')).map((u) => `${u.id}:${u.condicion}`).join()).toBe(c1);
    expect(diaDe(T0)).toBeGreaterThan(0);
  });
});
