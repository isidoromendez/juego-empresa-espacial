import { describe, expect, it } from 'vitest';
import { guardable, crearPartida } from '@light-delay/motor';
import { PRECIO_BASE_DE_COMBUSTIBLE, TANQUE_DE_PRODUCTOR_KG, RESERVA_DE_PRODUCTOR_KG, MS_POR_DIA } from '@light-delay/activos';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria, comprarEnEstacion, precioDeEstacion } from '../activos/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');

async function armar() {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const activosRepo = new RepositorioDeActivosEnMemoria();
  const activos = new ProveedorDeActivos(activosRepo);
  const provOrgs = proveedorDeOrganizaciones(orgs, personas);
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, provOrgs, activos);
  base.crearMundo('m1', guardable(crearPartida({ semilla: 7, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u1' })));
  await repo.transaccion('m1', (tx) => tx.leerNucleo()); // genera los proveedores
  const unidades = await activos.unidades('m1');
  const series = await activos.series('m1');
  const deOrg = (orgId: string) => unidades.find((u) => u.duenoId === orgId)!;
  const total = async () => (await activos.unidades('m1')).reduce((s, u) => s + u.combustibleKg + (u.reservaKg ?? 0), 0);
  return { activos, provOrgs, orgs, series, deOrg, total };
}

describe('combustible: productores, estaciones y compras', () => {
  it('el mundo trae un productor por cuerpo con reserva finita y su tanque lleno', async () => {
    const a = await armar();
    for (const id of ['o-combustible-t', 'o-combustible-l']) {
      const p = a.deOrg(id);
      expect(p.reservaKg).toBe(RESERVA_DE_PRODUCTOR_KG);
      expect(p.combustibleKg).toBe(TANQUE_DE_PRODUCTOR_KG);
    }
    expect(a.deOrg('o-estacion-1').combustibleKg).toBe(0);
  });

  it('la estación le compra al productor y le pagan con impuesto; el combustible total no cambia', async () => {
    const a = await armar();
    const antes = await a.total();
    const prod = a.deOrg('o-combustible-t');
    const est = a.deOrg('o-estacion-1');
    const pagar = (t: Parameters<typeof a.provOrgs.aplicar>[1]) => a.provOrgs.aplicar('m1', t);
    const r = await comprarEnEstacion(a.activos, pagar, { mundoId: 'm1', id: 'rep-1', cuerpo: 'tierra', kg: 100_000, enMs: T0, tasaDeImpuesto: 0.1, estacionUnidadId: prod.id, estacionOrganizacionId: 'o-combustible-t', naveUnidadId: est.id, compradorOrganizacionId: 'o-estacion-1' });
    expect(r.estado).toBe('aplicado');
    expect((await a.activos.unidad('m1', est.id))!.combustibleKg).toBe(100_000);
    expect((await a.activos.unidad('m1', prod.id))!.combustibleKg).toBe(TANQUE_DE_PRODUCTOR_KG - 100_000);
    expect(await a.total()).toBe(antes);
  });

  it('repetir la misma compra no mueve nada dos veces', async () => {
    const a = await armar();
    const prod = a.deOrg('o-combustible-t');
    const est = a.deOrg('o-estacion-1');
    const pagar = (t: Parameters<typeof a.provOrgs.aplicar>[1]) => a.provOrgs.aplicar('m1', t);
    const op = { mundoId: 'm1', id: 'rep-2', cuerpo: 'tierra' as const, kg: 50_000, enMs: T0, tasaDeImpuesto: 0.1, estacionUnidadId: prod.id, estacionOrganizacionId: 'o-combustible-t', naveUnidadId: est.id, compradorOrganizacionId: 'o-estacion-1' };
    await comprarEnEstacion(a.activos, pagar, op);
    const caja = (await a.orgs.leer('m1', 'o-estacion-1'))!.caja;
    const r2 = await comprarEnEstacion(a.activos, pagar, op);
    expect(r2.estado).toBe('ya-estaba');
    expect((await a.activos.unidad('m1', est.id))!.combustibleKg).toBe(50_000);
    expect((await a.orgs.leer('m1', 'o-estacion-1'))!.caja).toBe(caja);
  });

  it('el precio sube cuando baja el stock de la estación', async () => {
    const llena = precioDeEstacion({ cuerpo: 'tierra', stockKg: 400_000, capacidadKg: 400_000 });
    const media = precioDeEstacion({ cuerpo: 'tierra', stockKg: 200_000, capacidadKg: 400_000 });
    const casiVacia = precioDeEstacion({ cuerpo: 'tierra', stockKg: 10_000, capacidadKg: 400_000 });
    expect(llena).toBeLessThan(media);
    expect(media).toBeLessThan(casiVacia);
    expect(precioDeEstacion({ cuerpo: 'luna', stockKg: 400_000, capacidadKg: 400_000 })).toBeGreaterThan(precioDeEstacion({ cuerpo: 'tierra', stockKg: 400_000, capacidadKg: 400_000 }));
    expect(PRECIO_BASE_DE_COMBUSTIBLE.luna).toBeGreaterThan(PRECIO_BASE_DE_COMBUSTIBLE.tierra);
  });

  it('una nave no recibe más de lo que le cabe ni se paga: sin lugar', async () => {
    const a = await armar();
    const est = a.deOrg('o-estacion-1');
    const prod = a.deOrg('o-combustible-t');
    const pagar = (t: Parameters<typeof a.provOrgs.aplicar>[1]) => a.provOrgs.aplicar('m1', t);
    await comprarEnEstacion(a.activos, pagar, { mundoId: 'm1', id: 'rep-3', cuerpo: 'tierra', kg: 100_000, enMs: T0, tasaDeImpuesto: 0.1, estacionUnidadId: prod.id, estacionOrganizacionId: 'o-combustible-t', naveUnidadId: est.id, compradorOrganizacionId: 'o-estacion-1' });
    const nave = (await a.activos.unidadesDe('m1', 'o-arrendador'))[0]!;
    const cajaAntes = (await a.orgs.leer('m1', 'o-arrendador'))!.caja;
    const r = await comprarEnEstacion(a.activos, pagar, { mundoId: 'm1', id: 'carga-1', cuerpo: 'tierra', kg: 90_000, enMs: T0, tasaDeImpuesto: 0.1, estacionUnidadId: est.id, estacionOrganizacionId: 'o-estacion-1', naveUnidadId: nave.id, compradorOrganizacionId: 'o-arrendador' });
    expect(r.estado).toBe('sin-lugar');
    expect((await a.orgs.leer('m1', 'o-arrendador'))!.caja).toBe(cajaAntes);
  });

  it('el productor repone al ritmo máximo, sin pasar de su reserva ni de su tanque', async () => {
    const a = await armar();
    const prod = a.deOrg('o-combustible-l');
    const pagar = (t: Parameters<typeof a.provOrgs.aplicar>[1]) => a.provOrgs.aplicar('m1', t);
    const est = a.deOrg('o-estacion-2');
    await comprarEnEstacion(a.activos, pagar, { mundoId: 'm1', id: 'rep-4', cuerpo: 'luna', kg: 50_000, enMs: T0, tasaDeImpuesto: 0.1, estacionUnidadId: prod.id, estacionOrganizacionId: 'o-combustible-l', naveUnidadId: est.id, compradorOrganizacionId: 'o-estacion-2' });
    const antes = await a.total();
    const kg = await a.activos.producirHasta('m1', prod.id, T0 + MS_POR_DIA / 2);
    expect(kg).toBe(20_000); // 40.000 kg/día × medio día
    expect(await a.activos.producirHasta('m1', prod.id, T0 + MS_POR_DIA / 2)).toBe(0);
    expect((await a.activos.unidad('m1', prod.id))!.reservaKg).toBe(RESERVA_DE_PRODUCTOR_KG - 20_000);
    expect(await a.total()).toBe(antes); // sale de la reserva y entra al tanque: se conserva
    const mucho = await a.activos.producirHasta('m1', prod.id, T0 + 365 * MS_POR_DIA);
    expect(mucho).toBe(30_000); // el tanque solo admite lo que falta para llenarse
  });

  it('quemar combustible lo saca del mundo y lo registra', async () => {
    const a = await armar();
    const prod = a.deOrg('o-combustible-t');
    const antes = await a.total();
    const enElTanque = (await a.activos.fisicaDe('m1', prod.id))!.combustibleKg;
    expect(await a.activos.quemar('m1', prod.id, 'q-1', 1_000)).toBe('aplicado');
    expect(await a.activos.quemar('m1', prod.id, 'q-1', 1_000)).toBe('ya-estaba');
    // Si pide más de lo que queda (por ejemplo, tras una pérdida del tanque), se gasta todo lo que queda.
    expect(await a.activos.quemar('m1', prod.id, 'q-2', 1_000_000_000)).toBe('aplicado');
    expect((await a.activos.fisicaDe('m1', prod.id))?.combustibleKg).toBe(0);
    expect(await a.total()).toBe(antes - enElTanque);
  });
});
