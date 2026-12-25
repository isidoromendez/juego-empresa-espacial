import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { RespuestaComando } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { DespertadorFalso } from '../adaptadores/ia/despertadorFalso.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
const HORA = 3_600_000;
let n = 0;
const pedido = (cmd: unknown) => ({ idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)), versionApi: VERSION_API, cmd });
const run = (repo: RepositorioEnMemoria, cmd: unknown, ms = T0) => ejecutarComando('u1', pedido(cmd), { reloj: { ahora: () => new Date(ms) }, repositorio: repo, huella: huellaSha256 });
const mundo = (repo: RepositorioEnMemoria) => repo.mundos.get(mundoDe('u1'))!;
const salida = (repo: RepositorioEnMemoria) => mundo(repo).salida as { tipo: string; datos: Record<string, unknown>; despachado: boolean; estado: string; avisarDesdeMs: number; creadoEn: number }[];

async function conPartida() {
  const repo = new RepositorioEnMemoria();
  await run(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false });
  return repo;
}

describe('los eventos alimentan la cola de avisos', () => {
  it('la respuesta de una persona se avisa cuando llega (con la demora de señal), no cuando se escribe', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Hola, jefe.' }));
    const r = (await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'Hola Hana' }), { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador })) as Extract<RespuestaComando, { tipo: 'mensaje-enviado' }>;
    const suyo = mundo(repo).documentos.get(`empresas/e-jugador/canales/c-p-selene/mensajes/${r.mensajeId}-r`) as { visibleDesde: number };
    const item = salida(repo).find((s) => s.tipo === 'mensaje-de-persona')!;
    expect(item).toMatchObject({ despachado: false, estado: 'pendiente', creadoEn: T0 });
    expect(item.datos['canalId']).toBe('c-p-selene');
    expect(typeof item.datos['nombre']).toBe('string');
    expect(item.avisarDesdeMs).toBe(suyo.visibleDesde);
    expect(item.avisarDesdeMs).toBeGreaterThan(T0);
    expect(mundo(repo).meta.avisosEnCola).toBe(true);
  });

  it('los candidatos nuevos se avisan y siguen quedando en la historia', async () => {
    const repo = await conPartida();
    await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-rrhh', texto: 'Buscá un piloto.' }), { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador: new DespertadorFalso(() => ({ texto: 'Ya publiqué el aviso.', accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } })) });
    await run(repo, { tipo: 'abrirSesion' }, T0 + 48 * HORA);
    const nuevos = salida(repo).filter((s) => s.tipo === 'candidato-nuevo');
    expect(nuevos.length).toBeGreaterThan(0);
    expect(nuevos.every((s) => s.despachado === false && s.avisarDesdeMs === T0 + 48 * HORA)).toBe(true);
    expect(mundo(repo).anexos.some((a) => (a as { datos?: { tipo?: string } }).datos?.tipo === 'candidato-nuevo')).toBe(true);
    expect(mundo(repo).meta.avisosEnCola).toBe(true);
  });

  it('lo que es solo historia (movimientos) no entra en la cola', async () => {
    const repo = await conPartida();
    await run(repo, { tipo: 'abrirSesion' }, T0 + 40 * 24 * HORA);
    expect(salida(repo).some((s) => s.tipo === 'movimientos' || s.tipo === 'resumen-de-ausencia')).toBe(false);
  });
});
