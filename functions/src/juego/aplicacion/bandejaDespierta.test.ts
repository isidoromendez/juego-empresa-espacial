import type { EntradaDeBandeja, EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { Despertador } from '../puertos/despertador.js';
import { despertarPorBandeja, textoDeEntrada } from './bandejaDespierta.js';
import { ejecutarComando } from './ejecutarComando.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const HORA = 3_600_000;
const UID = 'u1';
const G = 'p-orbital';
const M = mundoDe(UID);

async function mundo() {
  const repo = new RepositorioEnMemoria();
  await ejecutarComando(UID, { idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(3)), versionApi: VERSION_API, cmd: { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false } }, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256 });
  return repo;
}
const entrada = (id: string, enrutadaEnMs: number, extra: Partial<EntradaDeBandeja> = {}): EntradaDeBandeja => ({ eventoId: id, personaId: G, empresaId: 'e-jugador', enMs: enrutadaEnMs - 1000, enrutadaEnMs, tipo: 'pedido-nuevo', texto: `Pasó ${id}.`, interesIds: ['i1'], motivo: 'los pedidos nuevos', via: 'clasificador', ...extra });
async function conEntradas(...es: EntradaDeBandeja[]) {
  const bandeja = new BandejaDeEventosEnMemoria();
  await bandeja.entregar(M, { entradas: es, decisiones: [], enrutados: [] });
  return bandeja;
}
function despertador(respuesta: (e: EntradaDeDespertar) => Partial<SalidaDeDespertar> | Error = () => ({})) {
  const entradas: EntradaDeDespertar[] = [];
  const d: Despertador = {
    despertar: (e) => {
      entradas.push(e);
      const r = respuesta(e);
      return r instanceof Error ? Promise.reject(r) : Promise.resolve({ idempotencia: e.idempotencia, ...r });
    },
  };
  return { d, entradas };
}
const deps = (d: Despertador, cuota = new CuotaEnMemoria()) => ({ reloj: { ahora: () => new Date(T0) }, cuota, despertador: d });
const correr = (repo: RepositorioEnMemoria, bandeja: BandejaDeEventosEnMemoria, d: Despertador, cuota?: CuotaEnMemoria, ahora = T0) => despertarPorBandeja(deps(d, cuota), repo, bandeja, huellaSha256, M, ahora);

describe('el miembro se despierta por lo que le llegó a su bandeja', () => {
  it('lo despierta con el motivo "bandeja", lo que le llegó y por qué, y después ya no hay nada sin ver', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 60_000), entrada('ev2', T0 - 30_000));
    const { d, entradas } = despertador();
    expect(await correr(repo, bandeja, d)).toBe(1);
    expect(entradas).toHaveLength(1);
    expect(entradas[0]).toMatchObject({ personaId: G, duenoId: 'e-jugador', motivo: { tipo: 'bandeja', origen: 'sistema' }, catalogo: [] });
    expect(entradas[0]!.novedades.map((n) => n.texto)).toEqual([textoDeEntrada(entrada('ev1', 0)), textoDeEntrada(entrada('ev2', 0))]);
    expect(entradas[0]!.novedades[0]!.texto).toContain('los pedidos nuevos');
    expect(entradas[0]!.instruccionesDelJuego).toContain('anotarInteres');
    expect(await correr(repo, bandeja, d)).toBe(0); // ya se le contó
    expect(entradas).toHaveLength(1);
  });

  it('sin entradas, no se despierta a nadie', async () => {
    const repo = await mundo();
    const { d, entradas } = despertador();
    expect(await correr(repo, new BandejaDeEventosEnMemoria(), d)).toBe(0);
    expect(entradas).toHaveLength(0);
  });

  it('lo que el miembro dice llega al jefe como novedad; una pregunta llega como consulta', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000));
    await correr(repo, bandeja, despertador(() => ({ mensaje: { para: 'e-jugador', texto: 'Ojo: llegó un pedido nuevo y lo estoy mirando.' } })).d);
    expect(JSON.stringify(repo.mundos.get(M)!.anexos)).toContain('Ojo: llegó un pedido nuevo y lo estoy mirando.');

    const bandeja2 = await conEntradas(entrada('ev2', T0 - 500));
    await correr(repo, bandeja2, despertador(() => ({ preguntaAlDueno: { pregunta: '¿Lo tomo o lo dejo pasar?' } })).d);
    const anexos = JSON.stringify(repo.mundos.get(M)!.anexos);
    expect(anexos).toContain('¿Lo tomo o lo dejo pasar?');
    expect(anexos).toContain('consulta-de-miembro');
    // Lo que dice un miembro por su bandeja no se registra como evento: no vuelve a despertar a nadie.
    expect([...repo.mundos.get(M)!.documentos.keys()].filter((r) => r.startsWith('eventos/') && r.includes('miembro'))).toEqual([]);
  });

  it('si el despertar falla, las entradas siguen sin ver y la cuota se devuelve', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000));
    const cuota = new CuotaEnMemoria();
    const roto = despertador(() => new Error('se cayó'));
    expect(await correr(repo, bandeja, roto.d, cuota)).toBe(0);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([G]);
    const bien = despertador();
    expect(await correr(repo, bandeja, bien.d, cuota)).toBe(1);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([]);
  });

  it('sin cuota, no se lo despierta y las entradas esperan', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000));
    const { d, entradas } = despertador();
    const cuota = { reservarDeMiembro: async () => false, devolverDeMiembro: async () => undefined, reservar: async () => true, devolver: async () => undefined } as unknown as CuotaEnMemoria;
    expect(await correr(repo, bandeja, d, cuota)).toBe(0);
    expect(entradas).toHaveLength(0);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([G]);
  });

  it('lo que le llegó hace más de 6 horas se da por perdido y no lo despierta', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('viejo', T0 - 7 * HORA));
    const { d, entradas } = despertador();
    expect(await correr(repo, bandeja, d)).toBe(0);
    expect(entradas).toHaveLength(0);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([]);
  });

  it('cuenta como mucho 10 entradas por vez y el resto queda para el próximo despertar', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(...Array.from({ length: 13 }, (_, i) => entrada(`ev${String(i).padStart(2, '0')}`, T0 - 20_000 + i)));
    const { d, entradas } = despertador();
    expect(await correr(repo, bandeja, d)).toBe(1);
    expect(entradas[0]!.novedades).toHaveLength(10);
    expect(await correr(repo, bandeja, d)).toBe(1);
    expect(entradas[1]!.novedades).toHaveLength(3);
    expect(await correr(repo, bandeja, d)).toBe(0);
  });

  it('un miembro que ya no está en el mundo no traba la bandeja', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000, { personaId: 'p-fantasma' }));
    const { d, entradas } = despertador();
    expect(await correr(repo, bandeja, d)).toBe(0);
    expect(entradas).toHaveLength(0);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([]);
  });
});
