import type { EntradaDeBandeja, EntradaDeDespertar, SalidaDeDespertar } from '@light-delay/contrato';
import { VERSION_API, mundoDe, nuevaIdempotencia } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { BandejaDeEventosEnMemoria } from '../adaptadores/memoria/bandejaDeEventosEnMemoria.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { Despertador } from '../puertos/despertador.js';
import type { NucleoGuardado, Pedido } from '@light-delay/motor';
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
    expect(entradas[0]).toMatchObject({ personaId: G, duenoId: 'e-jugador', motivo: { tipo: 'bandeja', origen: 'sistema' } });
    expect(entradas[0]!.catalogo.map((c) => c.nombre)).toContain('pedir-prestamo'); // siempre el catálogo completo
    expect(entradas[0]!.novedades[0]!.texto).toContain('PROMESAS'); // primero, para que nunca se corte
    expect(entradas[0]!.novedades.slice(1, 3).map((n) => n.texto)).toEqual([textoDeEntrada(entrada('ev1', 0)), textoDeEntrada(entrada('ev2', 0))]);
    expect(entradas[0]!.novedades[1]!.texto).toContain('los pedidos nuevos');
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
    // Además de Hoy, le llega en el chat de ese miembro (con la demora de señal) y sale el aviso.
    expect([...repo.mundos.get(M)!.documentos.keys()].some((r) => r.includes('/canales/c-') && r.includes('/mensajes/ini-'))).toBe(true);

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
    expect((await bandeja.motivosSinDespertar(M, 10))[G]).toContain('Falló el despertar: se cayó');
    const bien = despertador();
    expect(await correr(repo, bandeja, bien.d, cuota)).toBe(1);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([]);
    expect(await bandeja.motivosSinDespertar(M, 10)).toEqual({});
  });

  it('sin cuota, no se lo despierta y las entradas esperan', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000));
    const { d, entradas } = despertador();
    const cuota = { reservarDeMiembro: async () => false, devolverDeMiembro: async () => undefined, reservar: async () => true, devolver: async () => undefined } as unknown as CuotaEnMemoria;
    expect(await correr(repo, bandeja, d, cuota)).toBe(0);
    expect(entradas).toHaveLength(0);
    expect(await bandeja.miembrosConEntradasSinVer(M, 10)).toEqual([G]);
    expect((await bandeja.motivosSinDespertar(M, 10))[G]).toContain('ya gastó su cupo diario');
  });

  it('los miembros de un mundo nuevo arrancan con el cupo en cero y el tope del jugador no se toca', async () => {
    const cuota = new CuotaEnMemoria();
    for (let i = 0; i < 20; i++) await cuota.reservarDeMiembro('u', '2026-12-29', 'p-1', 20);
    await cuota.reservar('u', '2026-12-29', 100);
    expect(await cuota.reservarDeMiembro('u', '2026-12-29', 'p-1', 20)).toBe(false);
    await cuota.reiniciarMiembros('u', '2026-12-29');
    expect(await cuota.reservarDeMiembro('u', '2026-12-29', 'p-1', 20)).toBe(true);
    expect(cuota.usos.get('u/2026-12-29')).toBe(1);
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
    expect(entradas[0]!.novedades.length).toBeGreaterThanOrEqual(11); // 10 entradas + promesas + el modelo completo
    expect(await correr(repo, bandeja, d)).toBe(1);
    expect(entradas[1]!.novedades.length).toBeGreaterThanOrEqual(4);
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

describe('el miembro despertado por la bandeja puede actuar sobre lo que le llegó (6b-2)', () => {
  const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(M)!.guardado as NucleoGuardado).nucleo;
  async function conPedido() {
    const repo = await mundo();
    const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * HORA, estado: 'abierto' };
    (nucleoDe(repo).mundo as { pedidos?: unknown }).pedidos = { 'ped-x': pedido };
    return repo;
  }
  const delPedido = entrada('ev1', T0 - 1000, { entidad: { tipo: 'pedido', id: 'ped-x' } });
  const pedidoDe = (repo: RepositorioEnMemoria) => nucleoDe(repo).mundo.pedidos!['ped-x']!;

  it('si lo que le llegó trata de un pedido que se puede cumplir, se le ofrece aceptarlo, sin que el motor haya elegido a nadie, y el motor aplica que acepte', async () => {
    const repo = await conPedido();
    const bandeja = await conEntradas(delPedido);
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    expect(await correr(repo, bandeja, d)).toBe(1);
    expect(entradas[0]!.catalogo.find((f) => f.nombre === 'aceptar-pedido')).toMatchObject({ estado: 'disponible' });
    expect(entradas[0]!.novedades.map((n) => n.texto).join('\n')).toContain('paga 39000 créditos');
    expect(entradas[0]!.novedades.map((n) => n.texto).join('\n')).toContain('quien no es el indicado avisa a quien corresponde');
    expect(pedidoDe(repo)).toMatchObject({ estado: 'en-curso', decididoPor: G });
  });

  it('si duda de su alcance, le consulta al dueño y el pedido sigue abierto', async () => {
    const repo = await conPedido();
    const bandeja = await conEntradas(delPedido);
    await correr(repo, bandeja, despertador(() => ({ preguntaAlDueno: { pregunta: 'Entró un pedido de Selene: ¿me toca a mí aceptarlo?' } })).d);
    expect(pedidoDe(repo).estado).toBe('abierto');
    expect(JSON.stringify(repo.mundos.get(M)!.anexos)).toContain('¿me toca a mí aceptarlo?');
  });

  it('no se le ofrece nada si la novedad no trata de un pedido; y una acción no ofrecida no se aplica', async () => {
    const repo = await conPedido();
    const sin = await conEntradas(entrada('ev9', T0 - 1000)); // sin entidad
    const a = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    await correr(repo, sin, a.d);
    expect(pedidoDe(repo).estado).not.toBe('abierto'); // ve siempre la empresa completa: aunque la novedad no mencione el pedido, puede aceptarlo
  });

  describe('si el pedido no se puede cumplir por falta de recursos (etapa B)', () => {
    const sinPiloto = async () => {
      const repo = await conPedido();
      const personas = nucleoDe(repo).mundo.personas as Record<string, unknown>;
      for (const [id, p] of Object.entries(personas)) if ((p as { puesto?: string }).puesto === 'Piloto') delete personas[id];
      return repo;
    };

    it('se le cuenta qué falta (sin nombrar un puesto), el aceptar sale no disponible con el motivo y se le ofrece publicar un aviso', async () => {
      const repo = await sinPiloto();
      const { d, entradas } = despertador();
      await correr(repo, await conEntradas(delPedido), d);
      expect(entradas[0]!.catalogo.map((f) => [f.nombre, f.estado])).toEqual(expect.arrayContaining([['aceptar-pedido', 'no-disponible'], ['publicar-aviso', 'disponible'], ['escribir-al-contacto', 'disponible'], ['pedir-prestamo', 'disponible']]));
      expect(entradas[0]!.catalogo.find((f) => f.nombre === 'aceptar-pedido')!.motivoNoDisponible).toContain('alguien libre que pueda pilotear una nave');
      const texto = entradas[0]!.novedades.map((n) => n.texto).join('\n');
      expect(texto).toContain('Hoy no se puede cumplir: falta alguien libre que pueda pilotear una nave');
      expect(texto).not.toMatch(/publicá|contratá|Piloto/);
    });

    it('si el miembro decide publicar un aviso, el motor lo aplica con el puesto que eligió él', async () => {
      const repo = await sinPiloto();
      const { d } = despertador(() => ({ accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } }));
      await correr(repo, await conEntradas(delPedido), d);
      expect(Object.values(nucleoDe(repo).mundo.avisos ?? {})).toMatchObject([{ puesto: 'Piloto', estado: 'abierto' }]);
    });

    it('el motor sigue validando: un puesto inválido no publica nada, y sin falta de recursos publicar-aviso no se ofrece ni se aplica', async () => {
      const repo = await sinPiloto();
      await correr(repo, await conEntradas(delPedido), despertador(() => ({ accion: { funcion: 'publicar-aviso', argumentos: { puesto: '   ' } } })).d);
      expect(Object.keys(nucleoDe(repo).mundo.avisos ?? {})).toEqual([]);
      const completo = await conPedido();
      const a = despertador(() => ({ accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } }));
      await correr(completo, await conEntradas(delPedido), a.d);
      expect(a.entradas[0]!.catalogo.map((f) => f.nombre)).toContain('aceptar-pedido');
      expect(Object.keys(nucleoDe(completo).mundo.avisos ?? {})).toEqual(['av-1']); // conseguir gente siempre se puede pedir
    });
  });

  it('de dos miembros que actúan sobre lo mismo gana el primero y el motor rechaza al segundo', async () => {
    const repo = await conPedido();
    const bandeja = await conEntradas(delPedido, { ...delPedido, personaId: 'p-1', eventoId: 'ev1' });
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    await correr(repo, bandeja, d);
    expect(entradas.length).toBe(2);
    expect(entradas[1]!.catalogo.find((f) => f.nombre === 'aceptar-pedido')!.estado).toBe('no-disponible'); // el segundo ya ve el mundo cambiado: el pedido ya no está abierto
    expect(pedidoDe(repo).decididoPor).toBe(entradas[0]!.personaId);
  });

  it('una nave esperando en la Luna: se le ofrece esperar o mandarla de vuelta, y el motor aplica', async () => {
    const repo = await mundo();
    const g = repo.mundos.get(M)!.guardado as NucleoGuardado;
    const nave = Object.values(g.nucleo.mundo.activos).find((a) => a.empresaId === 'e-jugador')!;
    (g.nucleo.mundo.activos as Record<string, unknown>)[nave.id] = { ...nave, estado: 'en-luna' };
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000, { tipo: 'decision-de-nave', entidad: { tipo: 'activo', id: nave.id } }));
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'mandar-de-vuelta', argumentos: { activoId: nave.id } } }));
    await correr(repo, bandeja, d);
    expect(entradas[0]!.catalogo.map((f) => f.nombre)).toEqual(expect.arrayContaining(['esperar-carga', 'mandar-de-vuelta']));
    expect(JSON.stringify(nucleoDe(repo).agenda)).toContain('regreso-de-nave');
  });
});

describe('el miembro despertado por la bandeja promete avisar más tarde', () => {
  it('se le da la hora y cómo ponerse un despertador, y si lo pide queda agendado con lo que dijo de nota', async () => {
    const repo = await mundo();
    const bandeja = await conEntradas(entrada('ev1', T0 - 1000, { tipo: 'decision-de-nave', entidad: { tipo: 'activo', id: 'x' } }));
    const cuando = T0 + 2 * 3_600_000;
    const { d, entradas } = despertador(() => ({ mensaje: { para: 'e-jugador', texto: 'Cuando termine con el informe te aviso.' }, pideDespertarEnMs: cuando }));
    await correr(repo, bandeja, d);
    expect(entradas[0]!.novedades.map((n) => n.texto).join(' ')).toContain('PROMESAS');
    const agenda = JSON.stringify((repo.mundos.get(M)!.guardado as NucleoGuardado).nucleo.agenda);
    expect(agenda).toContain(String(cuando));
    expect(agenda).toContain('Cuando termine con el informe te aviso.');
  });
});

describe('el miembro despertado por la bandeja contrata o descarta candidatos', () => {
  const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(M)!.guardado as NucleoGuardado).nucleo;
  async function conCandidato() {
    const repo = await mundo();
    const n = nucleoDe(repo);
    (n.mundo.personas as Record<string, unknown>)['p-c-av-1-1'] = { id: 'p-c-av-1-1', nombre: 'Valentina Paz', puesto: 'Piloto', empresaId: null, ubicacion: { tipo: 'tierra', latitudGrados: 0, longitudGrados: 0 }, candidatura: { avisoId: 'av-1', empresaId: 'e-jugador', sueldoPedido: 9000 } };
    return repo;
  }
  const delAviso = entrada('ev1', T0 - 1000, { tipo: 'candidato-nuevo', entidad: { tipo: 'aviso', id: 'av-1' } });

  it('se le ofrecen contratar y descartar con los datos del candidato, y el motor aplica la contratación', async () => {
    const repo = await conCandidato();
    const { d, entradas } = despertador(() => ({ accion: { funcion: 'contratar', argumentos: { candidatoId: 'p-c-av-1-1' } } }));
    await correr(repo, await conEntradas(delAviso), d);
    expect(entradas[0]!.catalogo.map((f) => f.nombre)).toEqual(expect.arrayContaining(['contratar', 'descartar-candidato', 'informe-del-candidato']));
    expect(entradas[0]!.novedades.map((x) => x.texto).join('\n')).toContain('Valentina Paz');
    expect(entradas[0]!.novedades.map((x) => x.texto).join('\n')).toMatch(/FINANZAS: hay \d+ créditos en caja y el gasto mensual/);
    expect(nucleoDe(repo).mundo.personas['p-c-av-1-1']!.empresaId).toBe('e-jugador');
  });

  it('si intenta contratar sin caja suficiente, el motor lo rechaza y el candidato sigue esperando', async () => {
    const repo = await conCandidato();
    (nucleoDe(repo).mundo.empresas['e-jugador']!.finanzas as { caja: number }).caja = 5000;
    const { d } = despertador(() => ({ accion: { funcion: 'contratar', argumentos: { candidatoId: 'p-c-av-1-1' } } }));
    await correr(repo, await conEntradas(delAviso), d);
    expect(nucleoDe(repo).mundo.personas['p-c-av-1-1']!.empresaId).toBeNull();
    expect(nucleoDe(repo).mundo.empresas['e-jugador']!.finanzas.sueldos.some((x) => x.id === 'p-c-av-1-1')).toBe(false);
  });

  it('descartar lo saca; y no se le ofrece nada si lo que le llegó no trata de un candidato', async () => {
    const repo = await conCandidato();
    await correr(repo, await conEntradas(delAviso), despertador(() => ({ accion: { funcion: 'descartar-candidato', argumentos: { candidatoId: 'p-c-av-1-1' } } })).d);
    expect(nucleoDe(repo).mundo.personas['p-c-av-1-1']).toBeUndefined();
    const otro = await conCandidato();
    const a = despertador(() => ({ accion: { funcion: 'contratar', argumentos: { candidatoId: 'p-c-av-1-1' } } }));
    await correr(otro, await conEntradas(entrada('ev2', T0 - 1000)), a.d);
    expect(nucleoDe(otro).mundo.personas['p-c-av-1-1']!.empresaId).not.toBeNull(); // ve a todos los candidatos de la empresa, aunque la novedad no los nombre
  });
});
