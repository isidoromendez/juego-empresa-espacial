/**
 * Un mes simulado completo (30 días) con el segundo plano cada 10 minutos y reloj falso. Se miran los síntomas a
 * lo largo del mes: caja, pedidos, avisos y consultas que se acumulan, agenda, tamaño del mundo y fallos.
 * Escenarios: dueño ausente (nunca responde), y dueño ausente con criterio de monto.
 */
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { type NucleoGuardado, pedidosDe } from '@light-delay/motor';
import { historialDe, memoriaDe } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import { BandejaDeCasosEnMemoria } from '../adaptadores/memoria/bandejaEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { ejecutarComando } from './ejecutarComando.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const DIAS = 75;
const G = 'p-orbital';

async function mes(uid: string, conCriterio: boolean, hiberna = false) {
  const repo = new RepositorioEnMemoria();
  const reloj = { ahora: () => new Date(T0) };
  await ejecutarComando(uid, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'Mes', rubro: 'logística', induccion: false } }, { reloj, repositorio: repo, huella: huellaSha256 });
  if (conCriterio) {
    const m = new ModeloFalso(() => ({ texto: 'Dale.', propuestas: [{ tipo: 'guardar-criterio', texto: 'Hasta 60.000 sin consultar', pagoMaximoSinConsultar: 60_000 }] }));
    await ejecutarComando(uid, { idempotencia: nuevaIdempotencia(1_800_000_000_001, new Uint8Array(10).fill(4)), versionApi: VERSION_API, cmd: { tipo: 'enviarMensaje', canalId: 'c-p-orbital', texto: 'Hasta 60 mil sin consultarme' } }, { reloj, repositorio: repo, huella: huellaSha256, modelo: m });
  }
  let n = 0;
  const modelo = new ModeloFalso(() => ({ propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': `e-${n++ % 5}`, 'hace.nivel': 'consultar' }, texto: 'conclusión' }, { tipo: 'ajustar-relacion', delta: 0.1 } as never] }));
  const cuota = new CuotaEnMemoria();
  const bandeja = new BandejaDeCasosEnMemoria(huellaSha256);
  const nucleo = () => (repo.mundos.get(mundoDe(uid))!.guardado as NucleoGuardado).nucleo;
  let ahora = T0;
  let fallos = 0;
  let lecturas = 0;
  const dias: Record<string, unknown>[] = [];
  for (let paso = 0; paso < DIAS * 24 * 6; paso++) {
    ahora += 10 * 60_000;
    const r = await pasadaDelMotor(repo, huellaSha256, ahora, { diasHibernacion: hiberna ? 3 : 1000 }, undefined, { reloj: { ahora: () => new Date(ahora) }, modelo, cuota, bandeja });
    fallos += r.fallidos.length;
    lecturas += r.lecturas;
    if (paso % (24 * 6) === 0) {
      const nu = nucleo();
      const peds = Object.values(pedidosDe(nu.mundo));
      const cont = (e: string) => peds.filter((p) => p.estado === e).length;
      const e = Object.values(nu.mundo.empresas).find((x) => x.nombre === 'Mes')!;
      const naves = Object.values(nu.mundo.activos).map((a) => a.estado).join(',');
      dias.push({ dia: Math.round(paso / 144), caja: Math.round(e.finanzas.caja), abiertos: cont('abierto'), enCurso: cont('en-curso'), entregados: cont('entregado'), vencidos: cont('vencido'), guardados: peds.length, decisiones: Object.keys(nu.mundo.decisiones ?? {}).length, agenda: nu.agenda.length, kb: Math.round(JSON.stringify(nu).length / 1024), naves });
    }
  }
  let vuelta: unknown;
  if (hiberna) {
    const t = Date.now();
    const rr = await ejecutarComando(uid, { idempotencia: nuevaIdempotencia(1_800_000_000_002, new Uint8Array(10).fill(5)), versionApi: VERSION_API, cmd: { tipo: 'abrirSesion' } }, { reloj: { ahora: () => new Date(ahora) }, repositorio: repo, huella: huellaSha256 });
    const nu = nucleo();
    const e = Object.values(nu.mundo.empresas).find((x) => x.nombre === 'Mes')!;
    const peds = Object.values(pedidosDe(nu.mundo));
    vuelta = { respuesta: rr, msDeCalculo: Date.now() - t, caja: Math.round(e.finanzas.caja), kb: Math.round(JSON.stringify(nu).length / 1024), pedidos: peds.length, abiertos: peds.filter((p) => p.estado === 'abierto').length, agenda: nu.agenda.length, avanzadoHasta: new Date(nu.avanzadoHasta).toISOString(), ahora: new Date(ahora).toISOString() };
  }
  const m = repo.mundos.get(mundoDe(uid))!;
  const porTipo: Record<string, number> = {};
  for (const s of m.salida as { tipo?: string }[]) porTipo[s.tipo ?? '?'] = (porTipo[s.tipo ?? '?'] ?? 0) + 1;
  const nu = nucleo();
  return { vuelta, dias, fallos, lecturas, salidas: porTipo, anexos: m.anexos.length, documentos: m.documentos.size, escrituras: repo.escrituras, hechos: historialDe(nu.mundo, G).totales, memoria: memoriaDe(nu.mundo, G).datos.map((d) => `${d.clase}:${d.id}`), iaUsada: modelo.pedidos.length };
}

const maximo = (r: Awaited<ReturnType<typeof mes>>, campo: string) => Math.max(...r.dias.map((d) => d[campo] as number));

describe(`${DIAS} días`, () => {
  it.each([[false], [true]])('dueño ausente, con criterio=%s: sin fallos y con todo acotado', async (conCriterio) => {
    const r = await mes(conCriterio ? 'u-mes-c' : 'u-mes', conCriterio);
    expect(r.fallos).toBe(0);
    expect(r.lecturas).toBeLessThanOrEqual(Math.ceil(DIAS / 7)); // a lo sumo una por semana
    expect(r.iaUsada).toBe(r.lecturas); // la IA solo se usa en las lecturas
    expect(maximo(r, 'agenda')).toBeLessThan(25); // la agenda no se acumula
    expect(maximo(r, 'abiertos')).toBeLessThan(10); // los pedidos sin atender vencen
    expect(maximo(r, 'kb')).toBeLessThan(100); // el documento del mundo vive en uno solo (límite de 1 MiB)
    expect(maximo(r, 'decisiones')).toBeLessThan(25); // las decisiones resueltas viejas también se podan
    expect(maximo(r, 'guardados')).toBeLessThan(75); // los pedidos viejos se podan: no se guardan todos los que hubo
    expect(r.memoria.filter((m) => m.startsWith('postura')).length).toBeLessThanOrEqual(12);
    expect(r.dias.at(-1)!['caja']).toBeGreaterThan(0);
  }, 300_000);

  it('dueño que se va todo el período: el mundo hiberna y al volver se pone al día de un tirón', async () => {
    const r = await mes('u-mes-h', false, true);
    expect(r.fallos).toBe(0);
    expect(r.lecturas).toBe(0); // hibernado: no gasta IA
    expect(maximo(r, 'agenda')).toBeLessThan(25);
    const v = r.vuelta as { respuesta: { resumido: boolean; procesados: number }; msDeCalculo: number; kb: number; abiertos: number; avanzadoHasta: string; ahora: string };
    expect(v.respuesta.resumido).toBe(true);
    expect(v.respuesta.procesados).toBeGreaterThan(0);
    expect(v.avanzadoHasta).toBe(v.ahora); // quedó al día
    expect(v.msDeCalculo).toBeLessThan(5_000);
    expect(v.kb).toBeLessThan(100);
    expect(v.abiertos).toBeLessThan(10);
  }, 300_000);
});
