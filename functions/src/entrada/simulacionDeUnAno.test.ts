/**
 * Simulación de punta a punta (en memoria, sin IA): el avance del motor, el router, los despertares y las compras al
 * proveedor de activos reales, con un miembro simulado que decide leyendo SOLO lo que el juego le muestra. Sirve para
 * cazar callejones (estados de los que nadie puede salir con lo que ve) antes de producción.
 */
import { describe, expect, it } from 'vitest';
import type { EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import { Evento } from '@light-delay/contrato';
import { crearPartida, guardable, type Nucleo, type NucleoGuardado } from '@light-delay/motor';
import { mundoDe } from '@light-delay/modelo';
import { ClasificadorFalso } from '../juego/adaptadores/ia/clasificadorFalso.js';
import { BandejaDeEventosEnMemoria } from '../juego/adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { CuotaEnMemoria } from '../juego/adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../juego/adaptadores/memoria/repositorioEnMemoria.js';
import { huellaSha256 } from '../juego/adaptadores/huella/sha256.js';
import { pasadaDelMotor } from '../juego/aplicacion/motorProgramado.js';
import { ProveedorDeActivos, RepositorioDeActivosEnMemoria, forzarImprevisto } from '../activos/index.js';
import { RepositorioDeOrganizacionesEnMemoria } from '../organizaciones/index.js';
import { RepositorioDePersonasEnMemoria } from '../personas/adaptadores/memoria/repositorioEnMemoria.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { proveedorDeOrganizaciones } from './proveedorDeOrganizaciones.js';
import { RepositorioConProveedor } from './repositorioConProveedor.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;
const DIA = 24 * HORA;
const UID = 'u1';
const MUNDO = mundoDe(UID);

type Politica = (e: EntradaDeDespertar, texto: string) => { funcion: string; argumentos: Record<string, unknown> } | null;

async function simular(politica: Politica, dias: number, semilla = 7, forzados: readonly { readonly dia: number; readonly tipo: 'tormenta-solar' | 'falla-de-componente' | 'escasez-de-combustible' }[] = []) {
  const base = new RepositorioEnMemoria();
  const personas = new RepositorioDePersonasEnMemoria();
  const orgs = new RepositorioDeOrganizacionesEnMemoria();
  const activosRepo = new RepositorioDeActivosEnMemoria();
  const proveedor = new ProveedorDePersonas({ repo: personas, modelo: { generar: async () => ({}) }, nuevoId: () => 'x', ahora: () => T0 });
  const repo = new RepositorioConProveedor(base, personas, () => T0, proveedor, proveedorDeOrganizaciones(orgs, personas), new ProveedorDeActivos(activosRepo));
  const nucleo0 = crearPartida({ semilla, ahoraMs: T0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: UID, clientes: [] }); // como en el producto: los clientes los sortea el proveedor
  // Los miembros quieren enterarse de todo lo de la empresa (como el interés de área de un gerente).
  const mundo0 = nucleo0.mundo as unknown as { personas: Record<string, { id: string; empresaId?: string; candidatura?: unknown; intereses?: unknown; versionDeIntereses?: string }> };
  for (const p of Object.values(mundo0.personas)) if (p.empresaId === 'e-jugador') { p.intereses = [{ id: 'i-area', personaId: p.id, clase: 'area', texto: 'Todo lo que pasa en la empresa', desdeMs: T0 }]; p.versionDeIntereses = 'v1'; }
  base.crearMundo(MUNDO, guardable(nucleo0));
  base.mundos.get(MUNDO)!.meta.ultimaAperturaMs = T0;
  base.mundos.get(MUNDO)!.meta.proximoEventoMs = nucleo0.agenda.reduce((m, e) => Math.min(m, e.en), Infinity);
  const bandeja = new BandejaDeEventosEnMemoria();
  const cuota = new CuotaEnMemoria();
  const vistos: string[] = [];
  const despertador = {
    despertar: async (e: EntradaDeDespertar): Promise<SalidaDeDespertar> => {
      const texto = e.novedades.map((n) => n.texto).join('\n');
      const a = politica(e, texto);
      vistos.push(`${e.rol}|${e.motivo.tipo}|${a ? a.funcion : '-'}`);
      return { idempotencia: e.idempotencia, ...(a ? { accion: a } : {}) } as SalidaDeDespertar;
    },
  };
  const config = { diasHibernacion: 36500, cuotaDiariaIA: 1000, cuotaDiariaIAPorMiembro: 1000 };
  const enrutador = { clasificador: new ClasificadorFalso(() => 1), cache: bandeja, huella: huellaSha256, bandeja };
  const traza: string[] = [];
  const provActivos = new ProveedorDeActivos(activosRepo);
  const notas: string[] = [];
  for (let t = T0; t <= T0 + dias * DIA; t += 6 * HORA) {
    for (const f of forzados) if (t === T0 + f.dia * DIA) notas.push(`${f.dia}d ${f.tipo}: ${await forzarImprevisto(provActivos, MUNDO, { tipo: f.tipo, empresaId: 'e-jugador', ahoraMs: t })}`);
    const res = await pasadaDelMotor(repo, huellaSha256, t, config, 50, undefined, { reloj: { ahora: () => new Date(t) }, cuota, despertador, cuotaDiariaIA: 1000, cuotaDiariaIAPorMiembro: 1000 }, enrutador);
    { const m = base.mundos.get(MUNDO)!; const ag = ((m.guardado as NucleoGuardado).nucleo.agenda ?? []) as readonly { en: number }[]; m.meta.proximoEventoMs = ag.length ? ag.reduce((x, e) => Math.min(x, e.en), Infinity) : null; }
    if (res.fallidos.length && !traza.some((x) => x.startsWith('FALLO'))) traza.push(`FALLO a los ${Math.round((t - T0) / DIA)}d ${JSON.stringify(res)}`);
    for (const [ruta, d] of base.mundos.get(MUNDO)!.documentos) if (ruta.startsWith('eventos/')) bandeja.registrar(MUNDO, Evento.parse(d));
    const n = ((await repo.transaccion(MUNDO, async (tx) => tx.leerNucleo()))!.guardado as NucleoGuardado).nucleo as unknown as Nucleo;
    const naves = Object.values(n.mundo.activos).filter((a) => a.empresaId === 'e-jugador');
    traza.push(`${Math.round((t - T0) / DIA)}d caja=${Math.round(n.mundo.empresas['e-jugador']!.finanzas.caja)} ${naves.map((a) => `${a.matricula}:${a.estado}:${Math.round(a.fisica?.combustibleKg ?? 0)}`).join(',')}`);
  }
  const conteo: Record<string, number> = {};
  for (const ids of orgs.aplicadas.values()) for (const id of ids) { const k = id.split(':')[0] ?? id; conteo[k] = (conteo[k] ?? 0) + 1; }
  return { vistos, traza, repo, base, conteo, orgs, notas };
}

/** Un gerente razonable: solo usa lo que el juego le muestra en pantalla (el texto y el catálogo). */
const gerenteRazonable: Politica = (e, t) => {
  if (!/gerente|asistente/i.test(e.rol)) return null;
  const tiene = (f: string) => e.catalogo.some((x) => x.nombre === f && x.estado === 'disponible');
  const nave = /\b(a-[\w-]+)[):]/.exec(t)?.[1];
  // Una falla se ve en RECURSOS; si se puede arreglar (a bordo o en puerto), se pide.
  const falla = /\((a-[\w-]+)\): [^;]*?con fallas: (av-[\w-]+)/.exec(t);
  if (falla && tiene('reparar')) return { funcion: 'reparar', argumentos: { activoId: falla[1]!, averiaId: falla[2]! } };
  const falta = /faltan (\d+) kg/.exec(t)?.[1];
  if (nave && falta && tiene('cargar-combustible')) return { funcion: 'cargar-combustible', argumentos: { activoId: nave, kg: Number(falta) } };
  if (nave && /terminó de descargar en la Luna/.test(t) && tiene('mandar-de-vuelta')) return { funcion: 'mandar-de-vuelta', argumentos: { activoId: nave } };
  const ped = /Con lo que te llegó, hoy se puede actuar así\. El pedido (ped-\d+)/.exec(t)?.[1];
  if (ped && tiene('aceptar-pedido')) return { funcion: 'aceptar-pedido', argumentos: { pedidoId: ped } };
  return null;
};

function sinNaveVarada(traza: readonly string[]): void {
    // Cada línea de la traza es de 6 horas: la huella de la nave (estado y combustible) tiene que cambiar al menos cada 25 días.
    let desde = 0;
    let huellaPrevia = '';
    traza.forEach((x, i) => {
      const huella = x.replace(/^\d+d caja=-?\d+ /, '');
      if (huella !== huellaPrevia) { huellaPrevia = huella; desde = i; }
      expect(i - desde, `nave varada desde la línea ${desde}: ${huella}`).toBeLessThan(25 * 4);
    });
}

describe('simulación de punta a punta', () => {
  it('con imprevistos forzados (tormenta, falla y escasez) la empresa sigue operando', async () => {
    const r = await simular(gerenteRazonable, 60, 7, [{ dia: 12, tipo: 'tormenta-solar' }, { dia: 30, tipo: 'falla-de-componente' }, { dia: 45, tipo: 'escasez-de-combustible' }]);
    expect(r.notas.filter((n) => /u-inicial/.test(n))).toHaveLength(2);
    sinNaveVarada(r.traza);
    expect(r.traza.some((x) => /en-viaje/.test(x))).toBe(true);
    // La falla forzada se avisa, el miembro la ve en sus datos y la manda a reparar.
    expect(r.vistos.some((v) => v.endsWith('|reparar'))).toBe(true);
    // Los pedidos salen de clientes sorteados, no de los escritos a mano, y no siempre del mismo.
    const mundo = (r.base.mundos.get(MUNDO)!.guardado as NucleoGuardado).nucleo.mundo as unknown as { pedidos?: Record<string, { clienteId: string }> };
    const clientes = new Set(Object.values(mundo.pedidos ?? {}).map((p) => p.clienteId));
    expect([...clientes].every((c) => c.startsWith('o-cliente-'))).toBe(true);
    expect(clientes.size).toBeGreaterThan(1);
  }, 300_000);

  it('con un gerente razonable la empresa vuela y no queda ningún estado varado (la nave siempre cambia de estado en pocos días)', async () => {
    const r = await simular(gerenteRazonable, 90);
    sinNaveVarada(r.traza);
    expect(r.traza.some((x) => /en-luna/.test(x)) && r.traza.some((x) => /en-viaje/.test(x))).toBe(true);
    expect(r.traza.some((x) => x.startsWith('FALLO'))).toBe(false);
    expect(Object.keys(r.conteo)).toContain('cobro');
  }, 300_000);
});
