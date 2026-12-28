import { PRESTAMO_INICIAL } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { RespuestaComando } from '@light-delay/modelo';
import type { NucleoGuardado } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { avanzarEnSegundoPlano, mundosParaAvanzar } from './avance.js';
import { MS_POR_DIA } from './configuracion.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const DIA = MS_POR_DIA;
let n = 0;
const pedido = (cmd: unknown) => ({
  idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)),
  versionApi: VERSION_API,
  cmd,
});
const en = (ms: number) => ({ ahora: () => new Date(ms) });
const run = (repo: RepositorioEnMemoria, ms: number, cmd: unknown, uid = 'u1') =>
  ejecutarComando(uid, pedido(cmd), { reloj: en(ms), repositorio: repo, huella: huellaSha256 });
const crear = { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false };
/** Cuándo toca el próximo pago de sueldos: si ya pasó el mes, el pago de este mes se procesó. (La caja ya no sirve: el gerente también cobra pedidos.) */
const proximoSueldo = (repo: RepositorioEnMemoria, uid = 'u1') =>
  (repo.mundos.get(mundoDe(uid))!.guardado as NucleoGuardado).nucleo.agenda.filter((e) => e.tipo === 'pago-sueldos').reduce((m, e) => Math.min(m, e.en), Infinity);
const caja = (repo: RepositorioEnMemoria, uid = 'u1') =>
  (repo.mundos.get(mundoDe(uid))!.guardado as NucleoGuardado).nucleo.mundo.empresas['e-jugador']!.finanzas.caja;

describe('abrirSesion', () => {
  it('sin partida da un error claro', async () => {
    await expect(run(new RepositorioEnMemoria(), T0, { tipo: 'abrirSesion' })).rejects.toMatchObject({ codigo: 'sin-partida' });
  });

  it('al volver después de un mes, ya están pagados los sueldos y alquileres', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    const r = (await run(repo, T0 + 40 * DIA, { tipo: 'abrirSesion' })) as Extract<RespuestaComando, { tipo: 'sesion-abierta' }>;
    expect(r.tipo).toBe('sesion-abierta');
    expect(r.procesados).toBeGreaterThanOrEqual(2);
    expect(r.resumido).toBe(true); // 40 días > 7
    expect(proximoSueldo(repo)).toBeGreaterThan(T0 + 40 * DIA);
    expect(repo.mundos.get(mundoDe('u1'))!.anexos.length).toBeGreaterThan(0);
  });

  it('lo que pasa al avanzar queda registrado como eventos en el mundo, con la hora hasta la que se avanzó', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    for (let d = 1; d <= 6; d++) await run(repo, T0 + d * DIA, { tipo: 'abrirSesion' });
    const eventos = [...repo.mundos.get(mundoDe('u1'))!.documentos.entries()].filter(([ruta]) => ruta.startsWith('eventos/'));
    expect(eventos.length).toBeGreaterThan(0);
    for (const [, e] of eventos) expect(e).toMatchObject({ empresaId: 'e-jugador', tipo: expect.any(String), texto: expect.any(String), enMs: expect.any(Number) });
  });

  it('lo que pasó en el reloj del mundo (por ejemplo, los pagos agendados) también queda como evento, a la hora agendada', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    await run(repo, T0 + 5 * DIA, { tipo: 'abrirSesion' });
    const eventos = [...repo.mundos.get(mundoDe('u1'))!.documentos.entries()].filter(([ruta]) => ruta.startsWith('eventos/')).map(([, e]) => e as { tipo: string; enMs: number; id: string });
    const delReloj = eventos.filter((e) => /-r\d\d-/.test(e.id));
    expect(delReloj.length).toBeGreaterThan(0);
    expect(delReloj.every((e) => e.enMs <= T0 + 5 * DIA)).toBe(true);
    expect(new Set(eventos.map((e) => e.id)).size).toBe(eventos.length);
  });

  it('una ausencia corta no se resume y no mueve nada si no pasó ningún evento', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    const r = (await run(repo, T0 + 60_000, { tipo: 'abrirSesion' })) as Extract<RespuestaComando, { tipo: 'sesion-abierta' }>;
    expect(r).toMatchObject({ procesados: 0, resumido: false });
    expect(caja(repo)).toBe(PRESTAMO_INICIAL);
  });

  it('abrir marca la última apertura y deja el próximo evento para el segundo plano', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    await run(repo, T0 + 5 * DIA, { tipo: 'abrirSesion' });
    const meta = repo.mundos.get(mundoDe('u1'))!.meta;
    expect(meta.ultimaAperturaMs).toBe(T0 + 5 * DIA);
    expect(meta.proximoEventoMs).not.toBeNull(); // queda para el segundo plano: el próximo evento o un despertador vencido que espera a su miembro
  });
});

describe('segundo plano', () => {
  it('avanza los mundos vencidos y no toca la última apertura', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    const ahora = T0 + 20 * DIA;
    const pendientes = await mundosParaAvanzar(repo, ahora, { diasHibernacion: 30 });
    expect(pendientes).toHaveLength(1);
    const p = pendientes[0]!;
    await avanzarEnSegundoPlano(repo, huellaSha256, p.mundoId, p.proximoEventoMs, ahora);
    expect(proximoSueldo(repo)).toBeGreaterThan(ahora);
    expect(repo.mundos.get(mundoDe('u1'))!.meta.ultimaAperturaMs).toBe(T0);
  });

  it('una tarea repetida no procesa dos veces lo mismo', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    const ahora = T0 + 20 * DIA;
    const p = (await mundosParaAvanzar(repo, ahora, { diasHibernacion: 30 }))[0]!;
    await avanzarEnSegundoPlano(repo, huellaSha256, p.mundoId, p.proximoEventoMs, ahora);
    const c = caja(repo);
    const r = await avanzarEnSegundoPlano(repo, huellaSha256, p.mundoId, p.proximoEventoMs, ahora + 1000);
    expect(r.repetido).toBe(true);
    expect(caja(repo)).toBe(c);
  });

  it('con la perilla en 3 días, un mundo sin abrir hace más de 3 días hiberna: el segundo plano no lo toca', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    expect(await mundosParaAvanzar(repo, T0 + 20 * DIA, { diasHibernacion: 3 })).toEqual([]);
    expect(await mundosParaAvanzar(repo, T0 + 20 * DIA, { diasHibernacion: 30 })).toHaveLength(1);
  });

  it('al despertar, abrirSesion lo pone al día', async () => {
    const repo = new RepositorioEnMemoria();
    await run(repo, T0, crear);
    await run(repo, T0 + 100 * DIA, { tipo: 'abrirSesion' });
    expect(proximoSueldo(repo)).toBeGreaterThan(T0 + 100 * DIA); // tres meses de sueldos pagados
    expect(await mundosParaAvanzar(repo, T0 + 100 * DIA + 1000)).toHaveLength(1); // los eventos están al día; solo falta despertar al gerente por su parte vencido
  });
});
