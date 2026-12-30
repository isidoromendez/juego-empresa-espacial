import { type EntradaDeDespertar, Evento } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { NucleoGuardado, Persona } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { ClasificadorFalso } from '../adaptadores/ia/clasificadorFalso.js';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { mundoActual } from '../puertos/contextoDeMundo.js';
import { MS_POR_DIA } from './configuracion.js';
import { ejecutarComando } from './ejecutarComando.js';
import { pasadaDelMotor } from './motorProgramado.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const crear = async (repo: RepositorioEnMemoria, uid: string) =>
  ejecutarComando(
    uid,
    { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(uid.length * 7)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } },
    { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 },
  );
const LARGA = { diasHibernacion: 100 };
const proximoSueldo = (repo: RepositorioEnMemoria, uid: string) =>
  (repo.mundos.get(mundoDe(uid))!.guardado as NucleoGuardado).nucleo.agenda.filter((e) => e.tipo === 'pago-sueldos').reduce((m, e) => Math.min(m, e.en), Infinity);

describe('pasadaDelMotor', () => {
  it('avanza los mundos con eventos vencidos y no toca los que no', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    expect((await pasadaDelMotor(repo, huellaSha256, T0 + 1000, LARGA)).avanzados).toBe(0);
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA, LARGA);
    expect(r.candidatos).toBe(1);
    expect(r.avanzados).toBe(1);
    expect(r.fallidos).toEqual([]);
    expect(proximoSueldo(repo, 'u1')).toBeGreaterThan(T0 + 35 * MS_POR_DIA); // se pagaron los sueldos del mes
  });

  it('una vez por hora completa la agenda de un mundo quieto (sin nada vencido), sin usar IA', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    const mundo = repo.mundos.get(mundoDe('u1'))!;
    const g = mundo.guardado as NucleoGuardado;
    const sinParte = { ...g, nucleo: { ...g.nucleo, agenda: g.nucleo.agenda.filter((e) => e.tipo !== 'parte-del-miembro') } };
    mundo.guardado = sinParte;
    const tieneParte = () => (repo.mundos.get(mundoDe('u1'))!.guardado as NucleoGuardado).nucleo.agenda.some((e) => e.tipo === 'parte-del-miembro');
    expect(tieneParte()).toBe(false);
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 1000, LARGA); // la hora en punto (22:00): revisa y completa
    expect(r.avanzados).toBe(0);
    expect(r.fallidos).toEqual([]);
    expect(tieneParte()).toBe(true);
  });

  it('no avanza mundos hibernados (más de 3 días sin abrir)', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA, { diasHibernacion: 3, cuotaDiariaIA: 100, cuotaDiariaIAPorMiembro: 20 });
    expect(r.candidatos).toBe(0);
  });

  it('respeta el tope por pasada', async () => {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    await crear(repo, 'u22');
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 35 * MS_POR_DIA, LARGA, 1);
    expect(r.candidatos).toBe(2);
    expect(r.avanzados).toBe(1);
  });
});

describe('pasadaDelMotor y la bandeja de eventos', () => {
  const trasladarEventos = (repo: RepositorioEnMemoria, bandeja: BandejaDeEventosEnMemoria, mundoId: string) => {
    // La bandeja en memoria es aparte del repositorio: se le pasan los eventos que el avance dejó registrados.
    for (const [ruta, d] of repo.mundos.get(mundoId)!.documentos) if (ruta.startsWith('eventos/')) bandeja.registrar(mundoId, Evento.parse(d));
  };

  async function mundoConInteres() {
    const repo = new RepositorioEnMemoria();
    await crear(repo, 'u1');
    const mundoId = mundoDe('u1');
    const mundo = (repo.mundos.get(mundoId)!.guardado as NucleoGuardado).nucleo.mundo as unknown as { personas: Record<string, Persona> };
    const [gerenteId] = Object.keys(mundo.personas);
    // Le interesan los pagos de sueldos, de texto libre: pasa por el clasificador.
    mundo.personas[gerenteId!] = { ...mundo.personas[gerenteId!]!, intereses: [{ id: 'i1', personaId: gerenteId!, clase: 'area', texto: 'Todo lo que tenga que ver con la plata de la empresa.', desdeMs: T0 }], versionDeIntereses: 'v1' };
    return { repo, mundoId, gerenteId: gerenteId! };
  }

  it('lo que pasó al avanzar llega a la bandeja del miembro al que le interesa, y lo que no, no', async () => {
    const { repo, mundoId, gerenteId } = await mundoConInteres();
    const bandeja = new BandejaDeEventosEnMemoria();
    // Primero se avanza solo, sin router: los eventos quedan registrados y el mundo, marcado.
    await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA);
    expect(repo.mundos.get(mundoId)!.meta.eventosSinEnrutar).toBe(true);
    trasladarEventos(repo, bandeja, mundoId);
    const tipos = [...new Set((await bandeja.eventosSinEnrutar(mundoId, 1000)).map((e) => e.tipo))];
    const elQueImporta = tipos[0]!;
    const clasificador = new ClasificadorFalso((e) => (e.tipo === elQueImporta ? 0.95 : 0.1));
    // Después, una pasada con router (sin nada vencido en la agenda) igual mira el mundo marcado.
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, undefined, { clasificador, cache: bandeja, huella: huellaSha256, bandeja });
    expect(r.candidatos).toBe(1); // solo por el parte vencido del gerente, que nadie despertó (no hay despertador en este test); de la agenda no hay nada vencido
    expect(r.entradas).toBeGreaterThan(0);
    const llegadas = await bandeja.entradasDe(mundoId, gerenteId, 0, 100);
    expect(llegadas.length).toBe(r.entradas);
    expect(llegadas.every((e) => e.tipo === elQueImporta)).toBe(true);
  });

  it('cada mundo se trabaja marcado con su id (la IA de cada jugador depende de eso) y un mundo sin IA propia avanza pero no piensa', async () => {
    const { repo, mundoId } = await mundoConInteres();
    const bandeja = new BandejaDeEventosEnMemoria();
    const registrar = new Proxy(bandeja, { get: (o, p) => (p === 'eventosSinEnrutar' ? async (m: string, l: number) => (trasladarEventos(repo, o, m), o.eventosSinEnrutar(m, l)) : Reflect.get(o, p, o) as unknown) });
    const vistos: (string | undefined)[] = [];
    const clasificador = new ClasificadorFalso(() => { vistos.push(mundoActual()); return 1; });
    const consultados: string[] = [];
    // Sin IA propia: el mundo avanza pero no se enruta nada.
    const pausada = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, undefined, { clasificador, cache: bandeja, huella: huellaSha256, bandeja: registrar }, async (id) => { consultados.push(id); return false; });
    expect(pausada.avanzados).toBe(1);
    expect(pausada.entradas).toBe(0);
    expect(vistos).toEqual([]);
    expect(consultados).toContain(mundoId);
    // Con IA propia: se enruta, y el clasificador ve el mundo en el que está.
    const activa = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, undefined, { clasificador, cache: bandeja, huella: huellaSha256, bandeja: registrar }, async () => true);
    expect(activa.entradas).toBeGreaterThan(0);
    expect(new Set(vistos)).toEqual(new Set([mundoId]));
  });

  it('el router se corre en la misma pasada que avanza el mundo', async () => {
    const { repo, mundoId, gerenteId } = await mundoConInteres();
    const bandeja = new BandejaDeEventosEnMemoria();
    const registrar = new Proxy(bandeja, { get: (o, p) => (p === 'eventosSinEnrutar' ? async (m: string, l: number) => (trasladarEventos(repo, o, m), o.eventosSinEnrutar(m, l)) : Reflect.get(o, p, o) as unknown) });
    const clasificador = new ClasificadorFalso(() => 1);
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, undefined, { clasificador, cache: bandeja, huella: huellaSha256, bandeja: registrar });
    expect(r.avanzados).toBe(1);
    expect(r.entradas).toBeGreaterThan(0);
    expect((await bandeja.entradasDe(mundoId, gerenteId, 0, 100)).length).toBe(r.entradas);
  });

  it('lo que llegó a la bandeja de un miembro lo despierta en la misma pasada, con el motivo "bandeja"', async () => {
    const { repo, gerenteId } = await mundoConInteres();
    const bandeja = new BandejaDeEventosEnMemoria();
    const registrar = new Proxy(bandeja, { get: (o, p) => (p === 'eventosSinEnrutar' ? async (m: string, l: number) => (trasladarEventos(repo, o, m), o.eventosSinEnrutar(m, l)) : Reflect.get(o, p, o) as unknown) });
    const despertados: { personaId: string; motivo: string; novedades: string[] }[] = [];
    const despertador = { despertar: async (e: EntradaDeDespertar) => (despertados.push({ personaId: e.personaId, motivo: e.motivo.tipo, novedades: e.novedades.map((n) => n.texto) }), { idempotencia: e.idempotencia }) };
    const gerentes = { reloj: { ahora: () => new Date(T0 + 6 * MS_POR_DIA) }, despertador };
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, gerentes, { clasificador: new ClasificadorFalso(() => 1), cache: bandeja, huella: huellaSha256, bandeja: registrar });
    expect(r.entradas).toBeGreaterThan(0);
    expect(r.despertaresDeBandeja).toBeGreaterThanOrEqual(1);
    const mio = despertados.find((d) => d.personaId === gerenteId && d.motivo === 'bandeja');
    expect(mio).toBeDefined();
    expect(mio!.novedades.join('\n')).toContain('te llegó porque te importa');
    expect(await bandeja.miembrosConEntradasSinVer(mundoDe('u1'), 10)).toEqual([]);
  });

  it('si el router falla, el mundo igual queda avanzado y no se cuenta como fallido', async () => {
    const { repo } = await mundoConInteres();
    const rota = { eventosSinEnrutar: async () => { throw new Error('se cayó'); }, entregar: async () => undefined, entradasDe: async () => [] };
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA, undefined, undefined, undefined, { clasificador: new ClasificadorFalso(), cache: new BandejaDeEventosEnMemoria(), huella: huellaSha256, bandeja: rota });
    expect(r.avanzados).toBe(1);
    expect(r.fallidos).toEqual([]);
    expect(r.entradas).toBe(0);
  });

  it('sin router, los eventos solo quedan registrados', async () => {
    const { repo } = await mundoConInteres();
    const r = await pasadaDelMotor(repo, huellaSha256, T0 + 6 * MS_POR_DIA, LARGA);
    expect(r.entradas).toBe(0);
  });
});
