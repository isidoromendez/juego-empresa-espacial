import { type Evento, type Interes, MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA, MAX_ESPERA_DE_ENRUTAMIENTO_MS, MAX_INTERESES_POR_CLASIFICACION, GUARDAR_CACHE_DE_CLASIFICACION_MS, UMBRAL_DE_CLASIFICACION } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import type { NucleoGuardado, Persona } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { ClasificadorFalso } from '../adaptadores/ia/clasificadorFalso.js';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import { ejecutarComando } from './ejecutarComando.js';
import { enrutarEventos, enrutarMundo } from './enrutador.js';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const HORA = 3_600_000;
const interes = (id: string, personaId: string, extra: Partial<Interes> = {}): Interes => ({ id, personaId, clase: 'propio', texto: `Interés ${id}`, desdeMs: T0 - HORA, ...extra });
const persona = (id: string, intereses: readonly Interes[], extra: Record<string, unknown> = {}): Persona =>
  ({ id, nombre: id, puesto: 'x', empresaId: 'e1', ...(intereses.length ? { intereses, versionDeIntereses: `v${intereses.map((i) => i.id).join('')}` } : {}), ...extra }) as unknown as Persona;
const evento = (id: string, tipo = 'pedido-nuevo', extra: Partial<Evento> = {}): Evento => ({ id, empresaId: 'e1', enMs: T0 - 1000, tipo, texto: `Pasó ${tipo}`, ...extra });
const armar = (puntuar?: ConstructorParameters<typeof ClasificadorFalso>[0]) => {
  const clasificador = new ClasificadorFalso(puntuar);
  const bandeja = new BandejaDeEventosEnMemoria();
  return { clasificador, bandeja, deps: { clasificador, cache: bandeja, huella: huellaSha256 } };
};

describe('el router de la bandeja', () => {
  it('un filtro exacto entrega sin preguntarle al clasificador', async () => {
    const { deps, clasificador } = armar();
    const ana = persona('ana', [interes('i1', 'ana', { filtro: { tipo: 'pedido-nuevo' } }), interes('i2', 'ana', { filtro: { tipo: 'nave-de-regreso' } })]);
    const r = await enrutarEventos(deps, 'm1', [ana], [evento('ev1')], T0);
    expect(clasificador.llamadas).toHaveLength(0);
    expect(r.entradas).toHaveLength(1);
    expect(r.entradas[0]).toMatchObject({ personaId: 'ana', eventoId: 'ev1', via: 'filtro', interesIds: ['i1'], motivo: 'Interés i1', texto: 'Pasó pedido-nuevo' });
    expect(r.enrutados).toEqual(['ev1']);
  });

  it('los intereses de texto libre pasan por el clasificador y entran los que superan el umbral', async () => {
    const { deps, clasificador } = armar((_e, i) => (i.texto.includes('nave') ? 0.95 : 0.4));
    const ana = persona('ana', [{ ...interes('i1', 'ana'), texto: 'cuando la nave quede libre' }]);
    const beto = persona('beto', [{ ...interes('i1', 'beto'), texto: 'pagos de clientes' }]);
    const r = await enrutarEventos(deps, 'm1', [ana, beto], [evento('ev1')], T0);
    expect(clasificador.llamadas).toHaveLength(1); // una sola llamada por evento, con los intereses de todos
    expect(clasificador.llamadas[0]!.intereses).toHaveLength(2);
    expect(r.entradas.map((e) => [e.personaId, e.via, e.puntaje])).toEqual([['ana', 'clasificador', 0.95]]);
    expect(r.decisiones[0]).toMatchObject({ clasificado: true, deCache: false, puntajes: { 'ana|i1': 0.95, 'beto|i1': 0.4 }, entregados: [{ personaId: 'ana', via: 'clasificador' }] });
  });

  it('un mensaje de un compañero va directo a su destinatario, sin clasificar, aunque no tenga intereses', async () => {
    const { deps, clasificador } = armar();
    const r = await enrutarEventos(deps, 'm1', [persona('ana', []), persona('beto', [])], [evento('ev1', 'mensaje-de-companero', { paraPersonaId: 'ana', texto: 'Beto te escribe: falta combustible' })], T0);
    expect(clasificador.llamadas).toHaveLength(0);
    expect(r.entradas).toHaveLength(1);
    expect(r.entradas[0]).toMatchObject({ personaId: 'ana', eventoId: 'ev1', texto: 'Beto te escribe: falta combustible' });
    expect(r.enrutados).toEqual(['ev1']);
  });

  it('el umbral es inclusivo', async () => {
    const { deps } = armar(() => UMBRAL_DE_CLASIFICACION);
    const r = await enrutarEventos(deps, 'm1', [persona('ana', [interes('i1', 'ana')])], [evento('ev1')], T0);
    expect(r.entradas).toHaveLength(1);
  });

  it('un mismo miembro con dos intereses que calzan recibe una sola entrada, con el filtro primero', async () => {
    const { deps } = armar(() => 1);
    const ana = persona('ana', [interes('i1', 'ana'), interes('i2', 'ana', { filtro: { tipo: 'pedido-nuevo' } })]);
    const r = await enrutarEventos(deps, 'm1', [ana], [evento('ev1')], T0);
    expect(r.entradas).toHaveLength(1);
    expect(r.entradas[0]).toMatchObject({ via: 'filtro', interesIds: ['i2', 'i1'], motivo: 'Interés i2' });
  });

  it('solo cuentan los miembros de la empresa del evento: ni otras empresas, ni candidatos, ni quien no anotó nada', async () => {
    const { deps, clasificador } = armar(() => 1);
    const personas = [
      persona('ana', [interes('i1', 'ana')]),
      persona('otra', [interes('i1', 'otra')], { empresaId: 'e2' }),
      persona('cand', [interes('i1', 'cand')], { candidatura: { avisoId: 'a', empresaId: 'e1', sueldoPedido: 1 } }),
      persona('vacio', []),
    ];
    const r = await enrutarEventos(deps, 'm1', personas, [evento('ev1')], T0);
    expect(r.entradas.map((e) => e.personaId)).toEqual(['ana']);
    expect(clasificador.llamadas[0]!.intereses).toHaveLength(1);
  });

  it('sin intereses de texto libre no se llama al clasificador, y el evento igual queda enrutado', async () => {
    const { deps, clasificador } = armar();
    const r = await enrutarEventos(deps, 'm1', [persona('vacio', [])], [evento('ev1')], T0);
    expect(clasificador.llamadas).toHaveLength(0);
    expect(r.enrutados).toEqual(['ev1']);
    expect(r.decisiones[0]).toMatchObject({ clasificado: false, deCache: false, entregados: [] });
  });

  describe('el caché', () => {
    const ana = persona('ana', [interes('i1', 'ana')]);

    it('un segundo evento del mismo tipo sale del caché, sin volver a preguntar', async () => {
      const { deps, clasificador } = armar(() => 1);
      const r = await enrutarEventos(deps, 'm1', [ana], [evento('ev1'), evento('ev2')], T0);
      expect(clasificador.llamadas).toHaveLength(1);
      expect(r.entradas.map((e) => [e.eventoId, e.via])).toEqual([['ev1', 'clasificador'], ['ev2', 'cache']]);
      expect(r.decisiones[1]).toMatchObject({ clasificado: false, deCache: true });
    });

    it('otro tipo de evento no usa el caché del primero', async () => {
      const { deps, clasificador } = armar(() => 1);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev1', 'a'), evento('ev2', 'b')], T0);
      expect(clasificador.llamadas).toHaveLength(2);
    });

    it('un alta, una baja o un cambio de intereses cambia la versión e invalida lo guardado', async () => {
      const { deps, clasificador } = armar(() => 1);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev1')], T0);
      const conOtro = persona('ana', [interes('i1', 'ana'), interes('i2', 'ana')]);
      const r = await enrutarEventos(deps, 'm1', [conOtro], [evento('ev2')], T0 + 1000);
      expect(clasificador.llamadas).toHaveLength(2);
      expect(r.decisiones[0]).toMatchObject({ deCache: false, clasificado: true });
    });

    it('el caché de una empresa o un mundo no se mezcla con el de otro', async () => {
      const { deps, clasificador } = armar(() => 1);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev1')], T0);
      await enrutarEventos(deps, 'm2', [ana], [evento('ev1')], T0);
      expect(clasificador.llamadas).toHaveLength(2);
    });

    it('lo guardado vence a las 6 horas, aunque nada haya cambiado', async () => {
      const { deps, clasificador } = armar(() => 1);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev1')], T0);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev2')], T0 + GUARDAR_CACHE_DE_CLASIFICACION_MS - 1);
      expect(clasificador.llamadas).toHaveLength(1);
      await enrutarEventos(deps, 'm1', [ana], [evento('ev3')], T0 + GUARDAR_CACHE_DE_CLASIFICACION_MS);
      expect(clasificador.llamadas).toHaveLength(2);
    });
  });

  it('con muchos intereses se pregunta por tandas y cada puntaje vuelve a su dueño', async () => {
    const total = MAX_INTERESES_POR_CLASIFICACION + 5;
    const personas = Array.from({ length: total }, (_, k) => persona(`p${String(k).padStart(3, '0')}`, [{ ...interes('i1', `p${String(k).padStart(3, '0')}`), texto: `interés ${k}` }]));
    const { deps, clasificador } = armar((_e, i) => (i.texto === 'interés 52' ? 1 : 0));
    const r = await enrutarEventos(deps, 'm1', personas, [evento('ev1')], T0);
    expect(clasificador.llamadas.map((l) => l.intereses.length)).toEqual([MAX_INTERESES_POR_CLASIFICACION, 5]);
    expect(r.entradas.map((e) => e.personaId)).toEqual(['p052']); // el de la segunda tanda
  });

  describe('si el clasificador falla', () => {
    const rota = { clasificar: async () => { throw new Error('sin cuota'); } };
    const ana = persona('ana', [interes('i1', 'ana'), interes('i2', 'ana', { filtro: { tipo: 'pedido-nuevo' } })]);

    it('un evento joven se reintenta después, sin entregar nada a medias', async () => {
      const { bandeja } = armar();
      const r = await enrutarEventos({ clasificador: rota, cache: bandeja, huella: huellaSha256 }, 'm1', [ana], [evento('ev1')], T0);
      expect(r).toEqual({ entradas: [], decisiones: [], enrutados: [] });
    });

    it('uno que ya esperó demasiado se da por enrutado con lo que sí se pudo resolver y la falla en el registro', async () => {
      const { bandeja } = armar();
      const viejo = evento('ev1', 'pedido-nuevo', { enMs: T0 - MAX_ESPERA_DE_ENRUTAMIENTO_MS - 1 });
      const r = await enrutarEventos({ clasificador: rota, cache: bandeja, huella: huellaSha256 }, 'm1', [ana], [viejo], T0);
      expect(r.entradas.map((e) => e.via)).toEqual(['filtro']);
      expect(r.decisiones[0]).toMatchObject({ error: 'sin cuota', clasificado: false });
      expect(r.enrutados).toEqual(['ev1']);
    });
  });

  it('hay un tope de entradas por miembro y por pasada; lo que sobra se anota como descartado', async () => {
    const { deps } = armar();
    const ana = persona('ana', [interes('i1', 'ana', { filtro: { tipo: 'pedido-nuevo' } })]);
    const eventos = Array.from({ length: MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA + 5 }, (_, k) => evento(`ev${String(k).padStart(3, '0')}`));
    const r = await enrutarEventos(deps, 'm1', [ana], eventos, T0);
    expect(r.entradas).toHaveLength(MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA);
    expect(r.enrutados).toHaveLength(MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA + 5);
    expect(r.decisiones.reduce((n, d) => n + d.descartadas, 0)).toBe(5);
  });

  it('la entidad y el estado del evento llegan a la entrada', async () => {
    const { deps } = armar();
    const ana = persona('ana', [interes('i1', 'ana', { filtro: { entidadTipo: 'activo', entidadId: 'a-1', estado: 'libre' } })]);
    const r = await enrutarEventos(deps, 'm1', [ana], [evento('ev1', 'nave-libre', { entidad: { tipo: 'activo', id: 'a-1' }, estado: 'libre' }), evento('ev2', 'nave-libre', { entidad: { tipo: 'activo', id: 'a-2' }, estado: 'libre' })], T0);
    expect(r.entradas).toHaveLength(1);
    expect(r.entradas[0]).toMatchObject({ eventoId: 'ev1', entidad: { tipo: 'activo', id: 'a-1' }, estado: 'libre' });
  });
});

describe('una pasada del router sobre un mundo', () => {
  const T = Date.parse('2026-12-12T22:00:00.000Z');
  let n = 0;
  const pedido = (cmd: unknown) => ({ idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)), versionApi: VERSION_API, cmd });

  async function mundoConIntereses() {
    const repo = new RepositorioEnMemoria();
    await ejecutarComando('u1', pedido({ tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false }), { reloj: { ahora: () => new Date(T) }, repositorio: repo, huella: huellaSha256 });
    const m = repo.mundos.get(mundoDe('u1'))!;
    const mundo = (m.guardado as NucleoGuardado).nucleo.mundo as unknown as { personas: Record<string, Persona> };
    const [gerenteId] = Object.keys(mundo.personas);
    mundo.personas[gerenteId!] = { ...mundo.personas[gerenteId!]!, intereses: [interes('i1', gerenteId!, { filtro: { tipo: 'pedido-nuevo' } })], versionDeIntereses: 'v1' };
    return { repo, mundoId: mundoDe('u1'), gerenteId: gerenteId! };
  }

  it('lee los eventos nuevos, pone las entradas en la bandeja del miembro y los da por enrutados', async () => {
    const { repo, mundoId, gerenteId } = await mundoConIntereses();
    const { bandeja, deps } = armar();
    const empresaId = Object.values(((repo.mundos.get(mundoId)!.guardado as NucleoGuardado).nucleo.mundo as unknown as { personas: Record<string, Persona> }).personas)[0]!.empresaId!;
    bandeja.registrar(mundoId, { ...evento('ev1'), empresaId, enMs: T }, { ...evento('ev2', 'otra-cosa'), empresaId, enMs: T + 1 });
    const puestas = await enrutarMundo({ ...deps, bandeja }, repo, mundoId, T + 10);
    expect(puestas).toBe(1);
    expect((await bandeja.entradasDe(mundoId, gerenteId, 0, 10)).map((e) => e.eventoId)).toEqual(['ev1']);
    expect(await bandeja.eventosSinEnrutar(mundoId, 10)).toEqual([]);
    expect(bandeja.decisiones).toHaveLength(2); // también queda registrado el que no le interesó a nadie
    expect(await enrutarMundo({ ...deps, bandeja }, repo, mundoId, T + 20)).toBe(0); // repetir no duplica
  });

  it('sin eventos nuevos no lee el mundo, y sin mundo no hace nada', async () => {
    const { bandeja, deps } = armar();
    expect(await enrutarMundo({ ...deps, bandeja }, new RepositorioEnMemoria(), 'm-no-existe', T)).toBe(0);
    bandeja.registrar('m-no-existe', evento('ev1'));
    expect(await enrutarMundo({ ...deps, bandeja }, new RepositorioEnMemoria(), 'm-no-existe', T)).toBe(0);
  });

  it('la bandeja devuelve lo que llegó después de una hora dada, en orden', async () => {
    const { bandeja } = armar();
    await bandeja.entregar('m1', {
      enrutados: ['a', 'b'],
      decisiones: [],
      entradas: [
        { eventoId: 'b', personaId: 'ana', empresaId: 'e1', enMs: 20, enrutadaEnMs: 30, tipo: 't', texto: 'b', interesIds: ['i'], motivo: 'm', via: 'filtro' },
        { eventoId: 'a', personaId: 'ana', empresaId: 'e1', enMs: 10, enrutadaEnMs: 30, tipo: 't', texto: 'a', interesIds: ['i'], motivo: 'm', via: 'filtro' },
      ],
    });
    expect((await bandeja.entradasDe('m1', 'ana', 0, 10)).map((e) => e.eventoId)).toEqual(['a', 'b']);
    expect((await bandeja.entradasDe('m1', 'ana', 10, 10)).map((e) => e.eventoId)).toEqual(['b']);
    expect(await bandeja.entradasDe('m1', 'beto', 0, 10)).toEqual([]);
  });
});
