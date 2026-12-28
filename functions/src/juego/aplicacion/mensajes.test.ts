import { VERSION_API, mundoDe, nuevaIdempotencia, validarProyeccion } from '@light-delay/modelo';
import type { RespuestaComando } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria as RepositorioBase } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { TransaccionMundo } from '../puertos/repositorioMundo.js';
import { ModeloFalso } from '../adaptadores/ia/modeloFalso.js';
import { DespertadorFalso } from '../adaptadores/ia/despertadorFalso.js';
import { CuotaEnMemoria } from '../adaptadores/memoria/cuotaEnMemoria.js';
import type { Despertador } from '../puertos/despertador.js';
import type { ModeloIA } from '../puertos/modeloIA.js';
import { ejecutarComando } from './ejecutarComando.js';
import { novedadesDeDespegue } from './charla.js';
import { PUESTOS_DEL_PRIMER_MIEMBRO, type NucleoGuardado, type Pedido } from '@light-delay/motor';

/**
 * Como en producción, donde el proveedor de personas da de alta a cada candidato y este decide cuánto pide: al leer el mundo, a los
 * candidatos que todavía no se presentaron se les pone lo que pidieron.
 */
class RepositorioEnMemoria extends RepositorioBase {
  override transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T> {
    return super.transaccion(mundoId, (tx) =>
      fn({
        ...tx,
        leerNucleo: async () => {
          const l = await tx.leerNucleo();
          const mundo = (l?.guardado as { nucleo?: { mundo?: { personas?: Record<string, { nombre?: string; candidatura?: { sueldoPedido?: number } }> } } } | undefined)?.nucleo?.mundo;
          for (const p of Object.values(mundo?.personas ?? {})) if (p.candidatura && p.candidatura.sueldoPedido === undefined) p.candidatura.sueldoPedido = 7_000;
          const rrhh = mundo?.personas?.['p-1'];
          if (rrhh && rrhh.nombre === 'Persona nueva') rrhh.nombre = 'Renata Ibarra'; // el proveedor ya le dio nombre
          return l;
        },
      }),
    );
  }
}

const T0 = Date.parse('2026-12-12T22:00:00.000Z');
let n = 0;
const pedido = (cmd: unknown) => ({
  idempotencia: nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(++n % 250)),
  versionApi: VERSION_API,
  cmd,
});
const run = (repo: RepositorioEnMemoria, cmd: unknown, p = pedido(cmd), ms = T0) =>
  ejecutarComando('u1', p, { reloj: { ahora: () => new Date(ms) }, repositorio: repo, huella: huellaSha256 });

async function conPartida() {
  const repo = new RepositorioEnMemoria();
  await run(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'y', induccion: false });
  return repo;
}
const docs = (repo: RepositorioEnMemoria) => repo.mundos.get(mundoDe('u1'))!.documentos;
/** Lo que el dueño ya no hace con botones: se lo pide a RRHH en la charla y RRHH decide usar una función del juego (como en producción). */
const rrhhHace = (repo: RepositorioEnMemoria, funcion: string, argumentos: Record<string, unknown>, ms = T0) =>
  ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-1', texto: 'Ocupate de eso, por favor.' }), {
    reloj: { ahora: () => new Date(ms) },
    repositorio: repo,
    huella: huellaSha256,
    despertador: new DespertadorFalso(() => ({ texto: 'Listo, jefe.', accion: { funcion, argumentos } })),
  });
const publicarAviso = (repo: RepositorioEnMemoria, puesto: string, ms = T0) => rrhhHace(repo, 'publicar-aviso', { puesto }, ms);
const abrirDosVeces = async (repo: RepositorioEnMemoria) => {
  await run(repo, { tipo: 'abrirSesion' }, pedido({ tipo: 'abrirSesion' }), T0 + 48 * 3_600_000);
  await run(repo, { tipo: 'abrirSesion' }, pedido({ tipo: 'abrirSesion' }), T0 + 48 * 3_600_000);
};

describe('canales', () => {
  it('la partida trae un canal por cada persona con la que se puede hablar y tres por nave', async () => {
    const repo = await conPartida();
    const canales = [...repo.mundos.get(mundoDe('u1'))!.proyecciones.keys()].filter((r) => r.includes('/canales/'));
    expect(canales.sort()).toEqual([
      'empresas/e-jugador/canales/c-p-1',
      'empresas/e-jugador/canales/c-p-orbital',
      'empresas/e-jugador/canales/c-p-piloto',
      'empresas/e-jugador/canales/c-p-selene',
      'empresas/e-jugador/canales/ce-e-jugador',
      'empresas/e-jugador/canales/n-a-nave-alertas',
      'empresas/e-jugador/canales/n-a-nave-puente',
      'empresas/e-jugador/canales/n-a-nave-telemetria',
    ]);
    for (const [ruta, datos] of repo.mundos.get(mundoDe('u1'))!.proyecciones) expect(validarProyeccion(ruta, datos), ruta).toEqual({ ok: true });
  });
});

describe('enviarMensaje', () => {
  it('a la Luna: sale, llega un Δt después y la confirmación vuelve otro Δt más tarde', async () => {
    const repo = await conPartida();
    const r = (await run(repo, { tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'Hola Hana' })) as Extract<RespuestaComando, { tipo: 'mensaje-enviado' }>;
    expect(r.demoraMs).toBeGreaterThan(1100);
    expect(r.rxMs).toBe(T0 + r.demoraMs);
    expect(r.ackMs).toBe(T0 + 2 * r.demoraMs);
  });

  it('guarda el mensaje del jugador y la respuesta, que queda oculta hasta que llega', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Hola, jefe.' }));
    const r = (await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'Hola Hana' }), { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador })) as Extract<RespuestaComando, { tipo: 'mensaje-enviado' }>;
    const base = 'empresas/e-jugador/canales/c-p-selene/mensajes';
    const mio = docs(repo).get(`${base}/${r.mensajeId}`) as { visibleDesde: number; de: string };
    const suyo = docs(repo).get(`${base}/${r.mensajeId}-r`) as { visibleDesde: number; de: string; txMs: number };
    expect(mio).toMatchObject({ de: 'jugador', texto: 'Hola Hana', visibleDesde: T0 });
    expect(suyo.de).toBe('persona');
    expect(suyo.visibleDesde).toBeGreaterThan(r.ackMs); // llega después del ACK: tardó en contestar
    expect(suyo.visibleDesde).toBe(suyo.txMs + r.demoraMs);
    for (const [ruta, datos] of docs(repo)) expect(validarProyeccion(ruta, datos), ruta).toEqual({ ok: true });
  });

  it('repetir el mismo envío no duplica nada', async () => {
    const repo = await conPartida();
    const p = pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'Hola' });
    const a = await run(repo, p.cmd, p);
    const antes = docs(repo).size;
    const b = await run(repo, p.cmd, p, T0 + 5000);
    expect(b).toEqual(a);
    expect(docs(repo).size).toBe(antes);
  });

  it('un canal que no existe se rechaza', async () => {
    const repo = await conPartida();
    for (const canalId of ['c-nadie', 'x', 'c-p-ajeno']) {
      await expect(run(repo, { tipo: 'enviarMensaje', canalId, texto: 'hola' })).rejects.toMatchObject({ codigo: 'pedido-invalido' });
    }
  });

  it('sin partida da error claro', async () => {
    await expect(run(new RepositorioEnMemoria(), { tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'hola' })).rejects.toMatchObject({ codigo: 'sin-partida' });
  });
});

describe('enviarMensaje con IA', () => {
  const deps = (repo: RepositorioEnMemoria, despertador?: Despertador) => ({ reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, ...(despertador ? { despertador } : {}) });
  const enviar = (repo: RepositorioEnMemoria, canalId: string, despertador?: Despertador, p = pedido({ tipo: 'enviarMensaje', canalId, texto: 'Necesito plata para la nave' })) =>
    ejecutarComando('u1', p, deps(repo, despertador));
  const respuestaGuardada = (repo: RepositorioEnMemoria, r: unknown) =>
    docs(repo).get(`empresas/e-jugador/canales/c-p-selene/mensajes/${(r as { mensajeId: string }).mensajeId}-r`) as { texto: string };
  const respuestaOpcional = (repo: RepositorioEnMemoria, r: unknown) =>
    docs(repo).get(`empresas/e-jugador/canales/c-p-selene/mensajes/${(r as { mensajeId: string }).mensajeId}-r`) as { texto: string } | undefined;
  const mundoSalida = (repo: RepositorioEnMemoria) => repo.mundos.get(mundoDe('u1'))!.salida as { tipo: string }[];
  const caja = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe('u1'))!.guardado as { nucleo: { mundo: { empresas: Record<string, { finanzas: { caja: number } }> } } }).nucleo.mundo.empresas['e-jugador']!.finanzas.caja;

  it('la respuesta sale del modelo y queda registrado su uso', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Dale, jefe, lo veo hoy mismo.' }));
    const r = await enviar(repo, 'c-p-selene', despertador);
    expect(respuestaGuardada(repo, r).texto).toBe('Dale, jefe, lo veo hoy mismo.');
    expect(despertador.entradas).toHaveLength(1);
    expect(despertador.entradas[0]!.motivo).toEqual({ tipo: 'mensaje-del-dueno', origen: 'dueno' });
    expect(JSON.stringify(repo.mundos.get(mundoDe('u1'))!.anexos)).toContain('uso-ia');
  });

  describe('canal de la empresa', () => {
    const alCanal = (repo: RepositorioEnMemoria, texto: string, despertador?: Despertador) =>
      ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-jugador', texto }), deps(repo, despertador));
    const respuestas = (repo: RepositorioEnMemoria) =>
      [...docs(repo).entries()].filter(([ruta]) => ruta.includes('/canales/ce-e-jugador/mensajes/') && ruta.includes('-r-'));

    it('solo contestan a quienes les toca: los nombrados', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso(() => ({ texto: 'Acá estoy.' }));
      const r = await alCanal(repo, 'Tomás, ¿cómo viene la operación?', despertador);
      expect(r).toMatchObject({ tipo: 'mensaje-enviado' });
      expect(despertador.entradas).toHaveLength(1);
      const rs = respuestas(repo);
      expect(rs).toHaveLength(1);
      expect(rs[0]![1]).toMatchObject({ de: 'persona', deNombre: 'Tomás Aguirre', texto: 'Acá estoy.' });
    });

    it('si no nombra a nadie, nadie es despertado, y el mensaje sale igual', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso(() => ({ texto: 'x' }));
      const r = await alCanal(repo, 'Buen día a todos', despertador);
      expect(r).toMatchObject({ tipo: 'mensaje-enviado' });
      expect(despertador.entradas).toHaveLength(0);
      expect(respuestas(repo)).toHaveLength(0);
    });

    it('la respuesta queda oculta hasta que llega, y repetir el envío no vuelve a llamar a la IA', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso(() => ({ texto: 'Recibido.' }));
      const p = pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-jugador', texto: 'Tomás, ¿viste el informe?' });
      await ejecutarComando('u1', p, deps(repo, despertador));
      await ejecutarComando('u1', p, deps(repo, despertador));
      expect(despertador.entradas).toHaveLength(1);
      const [, d] = respuestas(repo)[0]!;
      expect((d as { visibleDesde: number }).visibleDesde).toBeGreaterThanOrEqual(T0);
    });

    it('al despertarse ven lo que no leyeron del chat, con la hora de cada mensaje, y no lo repiten', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso(() => ({ texto: 'Anotado.' }));
      const tarde = (min: number) => T0 + min * 60_000;
      const mandar = (texto: string, ms: number) => ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-jugador', texto }), { ...deps(repo, despertador), reloj: { ahora: () => new Date(ms) } });
      await mandar('Buen día equipo, hoy revisamos el presupuesto', tarde(0)); // a nadie en particular
      await mandar('Lucía, preparate para el vuelo', tarde(10)); // le toca a Lucía
      await mandar('Tomás, ¿cómo vamos con eso?', tarde(20)); // le toca a Tomás: tiene que ver lo anterior
      const paraTomas = despertador.novedades[1]!;
      expect(paraTomas).toContain('LO QUE TODAVÍA NO HABÍAS LEÍDO');
      expect(paraTomas).toContain('Buen día equipo, hoy revisamos el presupuesto');
      expect(paraTomas).toContain('Lucía, preparate para el vuelo');
      expect(paraTomas).toMatch(/\[\d\d\/\d\d \d\d:\d\d\] Jefe: Buen día equipo/);
      expect(paraTomas).toContain('HORARIOS');
      await mandar('Tomás, una más', tarde(30));
      const segundaVez = despertador.novedades[2]!;
      expect(segundaVez).not.toContain('Buen día equipo, hoy revisamos el presupuesto'); // ya lo había leído
      expect(segundaVez).not.toContain('Lucía, preparate para el vuelo');
      expect(paraTomas).toContain('Lucía Pereyra: Anotado.'); // también ve lo que contestaron los compañeros
    });

    it('si promete algo para más tarde y pide que lo despierten, el calendario le agenda el despertador con lo que dijo; si pide uno en el pasado, no', async () => {
      const repo = await conPartida();
      const cuando = T0 + 5 * 3_600_000;
      const d1 = new DespertadorFalso(() => ({ texto: 'Cuando aterrice la nave acepto lo de los equipos.', pideDespertarEnMs: cuando }));
      await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-orbital', texto: 'Tomás, tomá el pedido cuando llegue la nave' }), deps(repo, d1));
      const agenda = (repo.mundos.get(mundoDe('u1'))!.guardado as { nucleo: { agenda: { en: number; tipo: string; datos?: { nota?: string } }[] } }).nucleo.agenda;
      const suyo = agenda.find((e) => e.tipo === 'parte-del-miembro' && e.en === cuando);
      expect(suyo?.datos?.nota).toContain('Cuando aterrice la nave');
      const repo2 = await conPartida();
      const d2 = new DespertadorFalso(() => ({ texto: 'Ya.', pideDespertarEnMs: T0 - 1000 }));
      await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-orbital', texto: 'Hola' }), deps(repo2, d2));
      const agenda2 = (repo2.mundos.get(mundoDe('u1'))!.guardado as { nucleo: { agenda: { en: number; tipo: string }[] } }).nucleo.agenda;
      expect(agenda2.some((e) => e.en === T0 - 1000)).toBe(false);
    });

    it('si la IA falla al despertarlo, no leyó: lo no leído le sigue esperando', async () => {
      const repo = await conPartida();
      let falla = true;
      const despertador = new DespertadorFalso(() => {
        if (falla) throw new Error('caído');
        return { texto: 'Listo.' };
      });
      const mandar = (texto: string, ms: number) => ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-jugador', texto }), { ...deps(repo, despertador), reloj: { ahora: () => new Date(ms) } });
      await mandar('Aviso general para todos', T0);
      await mandar('Tomás, ¿lo viste?', T0 + 10 * 60_000); // falla: no leyó
      falla = false;
      await mandar('Tomás, ahora sí', T0 + 20 * 60_000);
      const ultimo = despertador.novedades[despertador.novedades.length - 1]!;
      expect(ultimo).toContain('Aviso general para todos');
      expect(ultimo).toContain('Tomás, ¿lo viste?');
    });

    it('si una respuesta nombra a un compañero, a ese compañero también le toca, cuando le llega la señal', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso((e) => ({ texto: e.personaId === 'p-piloto' ? 'Tomás, ¿podés ver esto de la nave?' : 'Listo, me ocupo.' }));
      await alCanal(repo, 'Lucía, revisá la nave', despertador);
      expect(despertador.entradas.map((e) => e.personaId)).toEqual(['p-piloto', 'p-orbital']);
      expect(despertador.entradas[1]!.motivo).toMatchObject({ tipo: 'mensaje-de-canal', origen: 'tercero' });
      expect(despertador.novedades[1]).toContain('TU COMPAÑERO Lucía Pereyra ESCRIBIÓ EN EL CANAL: Tomás, ¿podés ver esto de la nave?');
      const rs = respuestas(repo).map(([, d]) => d as { deNombre: string; txMs: number; visibleDesde: number });
      expect(rs).toHaveLength(2);
      const lucia = rs.find((r) => r.deNombre === 'Lucía Pereyra')!;
      const tomas = rs.find((r) => r.deNombre === 'Tomás Aguirre')!;
      expect(tomas.txMs).toBeGreaterThan(lucia.txMs); // contesta después de que le llegó lo de Lucía
    });

    it('hay topes: cada uno se despierta una sola vez por mensaje, y hay un máximo de rondas y de despertados', async () => {
      const repo = await conPartida();
      const despertador = new DespertadorFalso(() => ({ texto: 'Tomás, Lucía, Marina, Valeria, Orbital: miren esto, por favor.' }));
      await alCanal(repo, 'Tomás, Lucía, RRHH, operaciones: reunión', despertador);
      const ids = despertador.entradas.map((e) => e.personaId);
      expect(new Set(ids).size).toBe(ids.length);
      expect(ids.length).toBeLessThanOrEqual(6);
    });

    it('un canal de empresa ajena se rechaza', async () => {
      const repo = await conPartida();
      await expect(ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-selene', texto: 'hola' }), deps(repo))).rejects.toBeTruthy();
    });
  });

  it('sin proveedor, o si falla o contesta vacío, el mensaje sale igual y la persona no contesta', async () => {
    for (const despertador of [undefined, new DespertadorFalso(() => { throw new Error('caído'); }), new DespertadorFalso(() => ({ texto: '' }))]) {
      const repo = await conPartida();
      const r = await enviar(repo, 'c-p-selene', despertador);
      expect(r).toMatchObject({ tipo: 'mensaje-enviado' });
      expect(respuestaOpcional(repo, r)).toBeUndefined();
      expect(mundoSalida(repo).some((x) => x.tipo === 'mensaje-de-persona')).toBe(false);
    }
  });

  const conCuota = (repo: RepositorioEnMemoria, despertador: Despertador, cuota: CuotaEnMemoria, limite: number) =>
    ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'hola' }), { ...deps(repo, despertador), cuota, cuotaDiariaIA: limite });

  it('pasado el límite diario la persona no contesta y no se llama a la IA', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'IA' }));
    const cuota = new CuotaEnMemoria();
    const r1 = await conCuota(repo, despertador, cuota, 1);
    const r2 = await conCuota(repo, despertador, cuota, 1);
    expect(respuestaGuardada(repo, r1).texto).toBe('IA');
    expect(respuestaOpcional(repo, r2)).toBeUndefined();
    expect(despertador.entradas).toHaveLength(1);
  });

  it('si la IA falla, el cupo se devuelve', async () => {
    const repo = await conPartida();
    const cuota = new CuotaEnMemoria();
    await conCuota(repo, new DespertadorFalso(() => { throw new Error('caído'); }), cuota, 5);
    expect([...cuota.usos.values()].every((v) => v === 0)).toBe(true); // el del jugador y el del miembro
  });

  it('cada miembro tiene su cupo diario: uno que lo gasta no contesta y otro sigue con IA', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'IA' }));
    const cuota = new CuotaEnMemoria();
    const a = (canalId: string) => ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId, texto: 'hola' }), { ...deps(repo, despertador), cuota, cuotaDiariaIAPorMiembro: 1 });
    const r1 = await a('c-p-selene');
    const r2 = await a('c-p-selene');
    const r3 = await a('c-p-orbital');
    expect(respuestaGuardada(repo, r1).texto).toBe('IA');
    expect(respuestaOpcional(repo, r2)).toBeUndefined();
    expect((docs(repo).get(`empresas/e-jugador/canales/c-p-orbital/mensajes/${(r3 as { mensajeId: string }).mensajeId}-r`) as { texto: string }).texto).toBe('IA');
    expect(despertador.entradas).toHaveLength(2);
  });

  it('si no queda cupo del jugador, no se gasta el del miembro', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'IA' }));
    const cuota = new CuotaEnMemoria();
    await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'hola' }), { ...deps(repo, despertador), cuota, cuotaDiariaIA: 0 });
    expect([...cuota.usos.values()].every((v) => v === 0)).toBe(true);
    expect(despertador.entradas).toHaveLength(0);
  });

  it('un gasto por encima del tope de una propuesta no cambia la caja', async () => {
    const repo = await conPartida();
    const antes = caja(repo);
    const despertador = new DespertadorFalso(() => ({ texto: 'Hecho, te transfiero.', gasto: { monto: 90_000, concepto: 'regalo' } }));
    await enviar(repo, 'c-p-piloto', despertador);
    expect(caja(repo)).toBe(antes);
    expect(JSON.stringify(repo.mundos.get(mundoDe('u1'))!.anexos)).toContain('tope');
  });

  it('repetir el envío no vuelve a llamar al modelo', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Ok.' }));
    const p = pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto: 'hola' });
    await enviar(repo, 'c-p-selene', despertador, p);
    await enviar(repo, 'c-p-selene', despertador, p);
    expect(despertador.entradas).toHaveLength(1);
  });

  it('dos personas distintas reciben contextos distintos', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Ok.' }));
    await enviar(repo, 'c-p-selene', despertador);
    await enviar(repo, 'c-p-piloto', despertador);
    expect(despertador.novedades[0]).not.toBe(despertador.novedades[1]);
  });
});

describe('memoria de la conversación', () => {
  it('la segunda respuesta de la IA ve lo que ya se habló', async () => {
    const repo = await conPartida();
    const despertador = new DespertadorFalso(() => ({ texto: 'Recibido, jefe.' }));
    const d = { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador };
    const enviar = (texto: string) => ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-selene', texto }), d);
    await enviar('Primero revisá el combustible');
    await enviar('¿Y qué encontraste?');
    const segundo = despertador.novedades[1]!;
    expect(segundo).toContain('Jefe: Primero revisá el combustible');
    expect(segundo).toMatch(/\S+ \S+: Recibido, jefe\./);
    expect(despertador.novedades[0]!.match(/Primero revisá/g)).toHaveLength(1); // solo el mensaje actual, sin historial
    expect(segundo.match(/Primero revisá/g)).toHaveLength(1); // el historial no duplica el mensaje de recién
  });
});

describe('publicar un aviso (lo decide RRHH, ya no hay comando del dueño)', () => {
  it('publica el aviso, lo proyecta y rechaza repetirlo o un puesto inválido', async () => {
    const repo = await conPartida();
    await publicarAviso(repo, 'Piloto');
    const m = repo.mundos.get(mundoDe('u1'))!;
    const aviso = m.proyecciones.get('empresas/e-jugador/avisos/av-1')!;
    expect(validarProyeccion('empresas/e-jugador/avisos/av-1', aviso)).toEqual({ ok: true });
    expect(m.meta.proximoEventoMs).toBeLessThanOrEqual(T0 + 91 * 60_000); // se despierta para el primer candidato
    await publicarAviso(repo, 'Piloto'); // el motor no lo repite
    await publicarAviso(repo, '<b>'); // ni acepta un puesto inválido
    expect([...m.proyecciones.keys()].filter((r) => /\/avisos\//.test(r))).toEqual(['empresas/e-jugador/avisos/av-1']);
  });

  it('el dueño ya no tiene comandos para publicar avisos, contratar ni descartar: eso pasa por los miembros', async () => {
    const repo = await conPartida();
    for (const cmd of [{ tipo: 'publicarAviso', puesto: 'Piloto' }, { tipo: 'contratar', candidatoId: 'p-x' }, { tipo: 'descartarCandidato', candidatoId: 'p-x' }]) {
      await expect(run(repo, cmd)).rejects.toBeDefined();
    }
  });

  it('los candidatos aparecen al abrir la sesión pasado el tiempo y sus proyecciones son válidas', async () => {
    const repo = await conPartida();
    await publicarAviso(repo, 'Piloto');
    await abrirDosVeces(repo);
    const cand = [...repo.mundos.get(mundoDe('u1'))!.proyecciones].filter(([r]) => r.includes('/candidaturas/'));
    expect(cand).toHaveLength(3);
    for (const [ruta, datos] of cand) expect(validarProyeccion(ruta, datos), ruta).toEqual({ ok: true });
  });
});

describe('informe del candidato (lo escribe RRHH por su cuenta)', () => {
  const candidatoDe = async (repo: RepositorioEnMemoria) => {
    await publicarAviso(repo, 'Piloto');
    await abrirDosVeces(repo);
    return [...repo.mundos.get(mundoDe('u1'))!.proyecciones.keys()].find((r) => r.includes('/candidaturas/'))!.split('/').pop()!;
  };
  const ms = T0 + 48 * 3_600_000;

  it('RRHH deja escrito su informe con sus palabras y queda en la candidatura, sin pisarse después', async () => {
    const repo = await conPartida();
    const id = await candidatoDe(repo);
    await rrhhHace(repo, 'informe-del-candidato', { candidatoId: id, informe: 'Me cayó bien; llegó puntual y claro.' }, ms);
    const doc = repo.mundos.get(mundoDe('u1'))!.proyecciones.get(`empresas/e-jugador/candidaturas/${id}`) as { informe: string };
    expect(doc.informe).toBe('Me cayó bien; llegó puntual y claro.');
    expect(validarProyeccion(`empresas/e-jugador/candidaturas/${id}`, doc)).toEqual({ ok: true });
    await rrhhHace(repo, 'informe-del-candidato', { candidatoId: id, informe: 'Otro informe distinto del anterior.' }, ms + 1000);
    expect((repo.mundos.get(mundoDe('u1'))!.proyecciones.get(`empresas/e-jugador/candidaturas/${id}`) as { informe: string }).informe).toBe('Me cayó bien; llegó puntual y claro.');
  });

  it('RRHH ve lo que se notó en la entrevista (nunca rasgos ni defectos) y la función solo se ofrece si falta algún informe', async () => {
    const repo = await conPartida();
    await candidatoDe(repo);
    const despertador = new DespertadorFalso(() => ({ texto: 'Lo miro y te cuento.' }));
    const d = { reloj: { ahora: () => new Date(ms) }, repositorio: repo, huella: huellaSha256, despertador, entrevistaDe: async () => 'Habló mucho de sí mismo.' };
    await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-1', texto: '¿Qué te pareció?' }), d);
    const e = despertador.entradas[0]!;
    expect(e.catalogo.map((f) => f.nombre)).toContain('informe-del-candidato');
    const visto = JSON.stringify(e.novedades);
    expect(visto).toContain('Habló mucho de sí mismo.');
    expect(visto).toContain('Todavía no tiene informe');
    expect(visto + e.instruccionesDelJuego).not.toMatch(/temerario|rencoroso|desorganizado|vanidoso|mentiroso|impuntual/i);
    const todos = [...repo.mundos.get(mundoDe('u1'))!.proyecciones.keys()].filter((r) => r.includes('/candidaturas/')).map((r) => r.split('/').pop()!);
    for (const [i, c] of todos.entries()) await rrhhHace(repo, 'informe-del-candidato', { candidatoId: c, informe: 'Me pareció algo ególatra, pero capaz.' }, ms + 1000 + i);
    const despertador2 = new DespertadorFalso(() => ({ texto: 'Listo.' }));
    await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-1', texto: 'Gracias.' }), { ...d, reloj: { ahora: () => new Date(ms + 9000) }, despertador: despertador2 });
    expect(despertador2.entradas[0]!.catalogo.find((f) => f.nombre === 'informe-del-candidato')!.estado).toBe('no-disponible');
    expect(JSON.stringify(despertador2.entradas[0]!.novedades)).toContain('Informe que se hizo: Me pareció algo ególatra');
  });

  it('un candidato que no existe no cambia nada', async () => {
    const repo = await conPartida();
    await candidatoDe(repo);
    await rrhhHace(repo, 'informe-del-candidato', { candidatoId: 'p-c-av-9-1', informe: 'Un informe de nadie en particular.' }, ms);
    await rrhhHace(repo, 'informe-del-candidato', { candidatoId: 'p-piloto', informe: 'Un informe de un miembro.' }, ms + 1000);
    const docs = [...repo.mundos.get(mundoDe('u1'))!.proyecciones.entries()].filter(([r]) => r.includes('/candidaturas/')).map(([, v]) => v as { informe?: string });
    expect(docs.every((d) => !d.informe)).toBe(true);
  });
});

describe('contratar, descartar (los decide RRHH) y despedir (comando)', () => {
  const conCandidatos = async () => {
    const repo = await conPartida();
    await publicarAviso(repo, 'Piloto');
    await abrirDosVeces(repo);
    const id = [...repo.mundos.get(mundoDe('u1'))!.proyecciones.keys()].find((r) => r.includes('/candidaturas/'))!.split('/').pop()!;
    return { repo, id };
  };
  const gasto = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe('u1'))!.proyecciones.get('empresas/e-jugador/privado/finanzas') as { gastoMensual: number }).gastoMensual;
  const aLasPasadas48h = 48 * 3_600_000;

  it('contratar: el sueldo aparece en el gasto mensual y el legajo en el equipo', async () => {
    const { repo, id } = await conCandidatos();
    const antes = gasto(repo);
    const pide = (repo.mundos.get(mundoDe('u1'))!.proyecciones.get(`empresas/e-jugador/candidaturas/${id}`) as { sueldoPedido: number }).sueldoPedido;
    await rrhhHace(repo, 'contratar', { candidatoId: id }, T0 + aLasPasadas48h);
    expect(gasto(repo)).toBe(antes + pide);
    const m = repo.mundos.get(mundoDe('u1'))!;
    expect(validarProyeccion(`empresas/e-jugador/legajos/${id}`, m.proyecciones.get(`empresas/e-jugador/legajos/${id}`))).toEqual({ ok: true });
    expect([...m.proyecciones.keys()].some((k) => k.includes('/candidaturas/'))).toBe(false);
    const despues = gasto(repo);
    await rrhhHace(repo, 'contratar', { candidatoId: id }, T0 + aLasPasadas48h); // ya no es candidato: el motor no lo vuelve a contratar
    expect(gasto(repo)).toBe(despues);
  });

  it('descartar: el candidato desaparece, no cambia el gasto y no se puede descartar dos veces', async () => {
    const { repo, id } = await conCandidatos();
    const antes = gasto(repo);
    await rrhhHace(repo, 'descartar-candidato', { candidatoId: id }, T0 + aLasPasadas48h);
    expect(gasto(repo)).toBe(antes);
    expect(repo.mundos.get(mundoDe('u1'))!.proyecciones.has(`empresas/e-jugador/candidaturas/${id}`)).toBe(false);
    await rrhhHace(repo, 'descartar-candidato', { candidatoId: id }, T0 + aLasPasadas48h); // no pasa nada
    expect(gasto(repo)).toBe(antes);
  });

  it('despedir (lo decide RRHH en la charla): baja el gasto, se paga la indemnización y desaparece el legajo; no a sí misma ni a un desconocido', async () => {
    const repo = await conPartida();
    const antes = gasto(repo);
    const legajo = () => repo.mundos.get(mundoDe('u1'))!.proyecciones.has('empresas/e-jugador/legajos/p-piloto');
    await rrhhHace(repo, 'despedir', { personaId: 'nadie' }, T0 + 1_000);
    await rrhhHace(repo, 'despedir', { personaId: 'p-1' }, T0 + 2_000);
    expect(gasto(repo)).toBe(antes);
    expect(legajo()).toBe(true);
    await rrhhHace(repo, 'despedir', { personaId: 'p-piloto' }, T0 + 3_000);
    expect(gasto(repo)).toBe(antes - 6_000);
    expect(legajo()).toBe(false);
  });
});

describe('ecosistema de la partida', () => {
  const crearCon = async (modelo?: ModeloIA) => {
    const repo = new RepositorioEnMemoria();
    await ejecutarComando('u1', pedido({ tipo: 'crearPartida', nombreEmpresa: 'Astilleros', rubro: 'astillero', induccion: false }), {
      reloj: { ahora: () => new Date(T0) },
      repositorio: repo,
      huella: huellaSha256,
      ...(modelo ? { modelo } : {}),
    });
    return repo.mundos.get(mundoDe('u1'))!.proyecciones;
  };
  const nombres = (d: Map<string, unknown>) => [...d.entries()].filter(([k]) => /^empresas\/e-(orbital|selene)$/.test(k)).map(([, v]) => String((v as Record<string, unknown>)['nombre']));

  it('si contesta la IA, las empresas llevan sus nombres y el contacto de la minera nace del proveedor', async () => {
    const modelo = new ModeloFalso(() => ({ orbital: 'Perihelio Cargo', selene: { empresa: 'Mineras del Mare' } }));
    const d = await crearCon(modelo);
    expect(nombres(d).sort()).toEqual(['Mineras del Mare', 'Perihelio Cargo']);
    expect(JSON.stringify([...d.values()])).toContain('Responsable de planta');
    expect(modelo.pedidos[0]!.tarea).toBe('ecosistema');
  });

  it('si la IA devuelve algo inválido o repetido, salen los nombres de la lista y la partida se crea igual', async () => {
    const d = await crearCon(new ModeloFalso(() => ({ orbital: 'Igual', selene: { empresa: 'igual' } })));
    expect(nombres(d)).toHaveLength(2);
    expect(JSON.stringify([...d.values()])).not.toContain('Ana Paz');
  });

  it('sin IA también hay nombres, y dos semillas dan mundos con empresas distintas entre sí', async () => {
    expect(nombres(await crearCon())).toHaveLength(2);
    const { ecosistemaPorDefecto } = await import('@light-delay/motor');
    const todos = new Set(Array.from({ length: 12 }, (_, i) => JSON.stringify(ecosistemaPorDefecto(i))));
    expect(todos.size).toBeGreaterThan(3);
  });
});

describe('plantilla del rubro al crear la partida', () => {
  const crear = async (rubro: string, modelo?: ModeloIA) => {
    const repo = new RepositorioEnMemoria();
    await ejecutarComando('u1', pedido({ tipo: 'crearPartida', nombreEmpresa: 'Astilleros', rubro, induccion: false }), {
      reloj: { ahora: () => new Date(T0) },
      repositorio: repo,
      huella: huellaSha256,
      ...(modelo ? { modelo } : {}),
    });
    return repo.mundos.get(mundoDe('u1'))!;
  };
  const guardada = (m: Awaited<ReturnType<typeof crear>>) => JSON.stringify(m.anexos.filter((a) => (a as { ruta?: string }).ruta?.endsWith('/plantilla/actual')));

  it('un rubro hecho a mano no gasta IA', async () => {
    const modelo = new ModeloFalso(() => ({ orbital: 'Perihelio Cargo', selene: { empresa: 'Mineras del Mare' } }));
    const m = await crear('Minería lunar', modelo);
    expect(modelo.pedidos.map((p) => p.tarea)).toEqual(['ecosistema']);
    expect(guardada(m)).toContain('excavadoras');
  });

  it('otro rubro lo arma la IA con módulos del catálogo', async () => {
    const modelo = new ModeloFalso((p) => p.tarea === 'plantilla'
      ? { nombres: { trabajo: 'visita', trabajos: 'visitas', activo: 'cápsula', activos: 'cápsulas' }, modulos: ['trayectoria', 'inventada'], tiposDeTrabajo: ['vuelo corto'] }
      : { orbital: 'Perihelio Cargo', selene: { empresa: 'Mineras del Mare' } });
    const g = guardada(await crear('turismo orbital', modelo));
    expect(g).toContain('cápsulas');
    expect(g).toContain('"modulos":["trayectoria"]');
    expect(g).toContain('"origen":"ia"');
  });

  it('sin IA sale la genérica y la partida se crea igual', async () => {
    expect(guardada(await crear('turismo orbital'))).toContain('"origen":"respaldo"');
  });
});

describe('tablero de costo de IA', () => {
  it('cada llamada lograda suma su uso al día; una que falla no suma', async () => {
    const cuota = new CuotaEnMemoria();
    const ok = new ModeloFalso((p) => p.tarea === 'plantilla'
      ? { nombres: { trabajo: 'visita', trabajos: 'visitas', activo: 'cápsula', activos: 'cápsulas' }, modulos: ['cartera'], tiposDeTrabajo: ['vuelo'] }
      : { orbital: 'Perihelio Cargo', selene: { empresa: 'Mineras del Mare' } });
    const deps = (modelo: ModeloIA, uid: string) => ({ reloj: { ahora: () => new Date(T0) }, repositorio: new RepositorioEnMemoria(), huella: huellaSha256, modelo, cuota, uid });
    const d1 = deps(ok, 'u1');
    await ejecutarComando('u1', pedido({ tipo: 'crearPartida', nombreEmpresa: 'A', rubro: 'turismo orbital', induccion: false }), d1);
    expect(cuota.registros.map((r) => r.tarea)).toEqual(['ecosistema', 'plantilla']);
    expect(cuota.registros[0]!.uso.tokensEntrada).toBeGreaterThan(0);
    const roto = new ModeloFalso(() => { throw new Error('caído'); });
    await ejecutarComando('u2', pedido({ tipo: 'crearPartida', nombreEmpresa: 'B', rubro: 'turismo orbital', induccion: false }), deps(roto, 'u2'));
    expect(cuota.registros).toHaveLength(2);
  });
});

describe('primera sesión: bienvenida de RRHH y gancho del piloto', () => {
  const crear = (repo: RepositorioEnMemoria, despertador?: Despertador, p = pedido({ tipo: 'crearPartida', nombreEmpresa: 'Astilleros', rubro: 'Logística', induccion: true })) =>
    ejecutarComando('u1', p, { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, ...(despertador ? { despertador } : {}) });
  const ruta = 'empresas/e-jugador/canales/c-p-1/mensajes/bienvenida-rrhh';

  it('al crear la empresa con inducción, RRHH se presenta con sus palabras (no hay texto fijo) y es un mensaje válido', async () => {
    const repo = new RepositorioEnMemoria();
    const despertador = new DespertadorFalso(() => ({ texto: 'Hola, jefe. Soy Renata, de RRHH. Por ahora estamos solos.' }));
    await crear(repo, despertador);
    const m = repo.mundos.get(mundoDe('u1'))!.documentos.get(ruta) as { de: string; texto: string; visibleDesde: number };
    expect(m).toMatchObject({ de: 'persona', texto: 'Hola, jefe. Soy Renata, de RRHH. Por ahora estamos solos.' });
    expect(m.visibleDesde).toBeGreaterThan(T0);
    expect(validarProyeccion(ruta, m)).toEqual({ ok: true });
    expect(PUESTOS_DEL_PRIMER_MIEMBRO).toContain(despertador.entradas[0]!.rol as never);
    expect(despertador.novedades[0]).toContain('Astilleros');
    expect(despertador.novedades[0]).toContain('única persona');
    expect(despertador.novedades[0]).not.toMatch(/piloto/i); // el mundo no le dice qué puesto hace falta: lo deduce RRHH
  });

  it('sin despertador, o si falla, no hay mensaje de relleno y la partida se crea igual; repetir el comando no vuelve a llamar', async () => {
    const sin = new RepositorioEnMemoria();
    expect(await crear(sin)).toMatchObject({ tipo: 'partida-creada' });
    expect(sin.mundos.get(mundoDe('u1'))!.documentos.has(ruta)).toBe(false);
    const roto = new RepositorioEnMemoria();
    await expect(crear(roto, new DespertadorFalso(() => { throw new Error('cae'); }))).resolves.toMatchObject({ tipo: 'partida-creada' });
    expect(roto.mundos.get(mundoDe('u1'))!.documentos.has(ruta)).toBe(false);
    const repo = new RepositorioEnMemoria();
    const despertador = new DespertadorFalso(() => ({ texto: 'Hola, jefe.' }));
    const p = pedido({ tipo: 'crearPartida', nombreEmpresa: 'Astilleros', rubro: 'Logística', induccion: true });
    await crear(repo, despertador, p);
    await crear(repo, despertador, p);
    expect(despertador.entradas).toHaveLength(1);
  });

  it('sin inducción no hay bienvenida', async () => {
    const repo = await conPartida();
    expect(repo.mundos.get(mundoDe('u1'))!.documentos.has('empresas/e-jugador/canales/c-p-1/mensajes/bienvenida-rrhh')).toBe(false);
  });

  it('al aceptar el primer envío de la inducción, el piloto avisa con sus palabras que despegó; sin proveedor no hay mensaje; fuera de la inducción no', async () => {
    const preparar = async () => {
      const repo = new RepositorioEnMemoria();
      await run(repo, { tipo: 'crearPartida', nombreEmpresa: 'X', rubro: 'Logística', induccion: true });
      await publicarAviso(repo, 'Piloto');
      await run(repo, { tipo: 'abrirSesion' }, pedido({ tipo: 'abrirSesion' }), T0 + 10 * 60_000);
      await run(repo, { tipo: 'abrirSesion' }, pedido({ tipo: 'abrirSesion' }), T0 + 10 * 60_000);
      const claves = () => [...repo.mundos.get(mundoDe('u1'))!.proyecciones.keys()];
      const cand = claves().find((r) => r.includes('/candidaturas/'))!.split('/').pop()!;
      await rrhhHace(repo, 'contratar', { candidatoId: cand }, T0 + 10 * 60_000);
      const ped = claves().find((r) => /\/pedidos\/|trabajos\//.test(r));
      const pedidoId = (ped ?? 'empresas/e-jugador/trabajos/ped-1').split('/').pop()!;
      return { repo, cand, pedidoId };
    };
    // El dueño le pide a RRHH que acepte el pedido (RRHH decide usar la función); después el piloto escribe lo suyo.
    const aceptar = (repo: RepositorioEnMemoria, cand: string, pedidoId: string, delPiloto: (e: { personaId: string }) => { texto?: string }) => {
      const despertador = new DespertadorFalso((e) => (e.personaId === 'p-1' ? { texto: 'Listo, jefe.', accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId } } } : delPiloto(e)));
      return ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p-1', texto: 'Aceptá el pedido, por favor.' }), { reloj: { ahora: () => new Date(T0 + 10 * 60_000) }, repositorio: repo, huella: huellaSha256, despertador }).then(() => despertador);
    };

    const { repo, cand, pedidoId } = await preparar();
    const despertador = await aceptar(repo, cand, pedidoId, () => ({ texto: 'Jefe, ya estamos en el aire; falta poco.' }));
    const ruta = `empresas/e-jugador/canales/c-${cand}/mensajes/gancho-${pedidoId}`;
    const m = docs(repo).get(ruta) as { texto: string } | undefined;
    expect(m?.texto).toBe('Jefe, ya estamos en el aire; falta poco.');
    expect(validarProyeccion(ruta, m)).toEqual({ ok: true });
    const e = despertador.entradas.find((x) => x.personaId === cand)!;
    expect(e.personaId).toBe(cand);
    expect(e.catalogo).toEqual([]);
    expect(JSON.stringify(e.novedades)).toMatch(/Llegan en unos \d+ días?/);
    expect(JSON.stringify(repo.mundos.get(mundoDe('u1'))!.anexos)).toContain('despegue');

    const sin = await preparar();
    await aceptar(sin.repo, sin.cand, sin.pedidoId, () => ({}));
    expect(docs(sin.repo).has(`empresas/e-jugador/canales/c-${sin.cand}/mensajes/gancho-${sin.pedidoId}`)).toBe(false);

    const roto = await preparar();
    await aceptar(roto.repo, roto.cand, roto.pedidoId, () => { throw new Error('cae'); });
    expect(docs(roto.repo).has(`empresas/e-jugador/canales/c-${roto.cand}/mensajes/gancho-${roto.pedidoId}`)).toBe(false);
  });

  it('las novedades del despegue dicen cuántos días faltan', () => {
    expect(JSON.stringify(novedadesDeDespegue(3 * 86_400_000))).toContain('unos 3 días');
    expect(JSON.stringify(novedadesDeDespegue(10 * 3_600_000))).toContain('unos 1 día.');
  });
});

describe('probar push', () => {
  const ejecutarConAvisos = (disp: { id: string; token: string }[], invalidos: string[] = []) => {
    const enviados: { tokens: readonly string[]; titulo: string; imagen?: string; texto: string }[] = [];
    const quitados: string[] = [];
    const avisos = {
      registro: { dispositivos: async () => disp, quitar: async (_u: string, id: string) => void quitados.push(id), zonaHoraria: async () => null, reservar: async () => 'reservado' as const },
      notificador: { enviar: async (tokens: readonly string[], a: { titulo: string; texto: string; imagen?: string }) => (enviados.push({ tokens, ...a }), { invalidos, aceptados: tokens.length - invalidos.length, errores: [] }) },
    };
    return { enviados, quitados, correr: () => ejecutarComando('u1', pedido({ tipo: 'probarPush', codigo: 'AB3KX' }), { reloj: { ahora: () => new Date(T0) }, repositorio: new RepositorioEnMemoria(), huella: huellaSha256, avisos }) };
  };

  it('manda un aviso completo con el código, título, texto e imagen', async () => {
    const t = ejecutarConAvisos([{ id: 'd1', token: 'tok1' }]);
    expect(await t.correr()).toEqual({ tipo: 'push-probado', dispositivos: 1, enviados: 1 });
    expect(t.enviados[0]!.titulo).toContain('AB3KX');
    expect(t.enviados[0]!.texto).toContain('AB3KX');
    expect(t.enviados[0]!.imagen).toMatch(/^https:\/\//);
  });

  it('quita los dispositivos que FCM da por inválidos y no cuenta su envío', async () => {
    const t = ejecutarConAvisos([{ id: 'd1', token: 'a' }, { id: 'd2', token: 'b' }], ['b']);
    expect(await t.correr()).toEqual({ tipo: 'push-probado', dispositivos: 2, enviados: 1 });
    expect(t.quitados).toEqual(['d2']);
  });

  it('sin dispositivos no manda nada; el código tiene que ser válido', async () => {
    const t = ejecutarConAvisos([]);
    expect(await t.correr()).toEqual({ tipo: 'push-probado', dispositivos: 0, enviados: 0 });
    expect(t.enviados).toHaveLength(0);
    await expect(ejecutarComando('u1', pedido({ tipo: 'probarPush', codigo: 'x y' }), { reloj: { ahora: () => new Date(T0) }, repositorio: new RepositorioEnMemoria(), huella: huellaSha256 })).rejects.toThrow();
  });
});

describe('la charla le muestra al miembro la situación de la empresa y le ofrece las mismas funciones (etapa C)', () => {
  const nucleoDe = (repo: RepositorioEnMemoria) => (repo.mundos.get(mundoDe('u1'))!.guardado as NucleoGuardado).nucleo;
  const conPedido = async () => {
    const repo = await conPartida();
    const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * 3_600_000, estado: 'abierto' };
    (nucleoDe(repo).mundo as { pedidos?: unknown }).pedidos = { 'ped-x': pedido };
    return repo;
  };
  const hablar = (repo: RepositorioEnMemoria, canalId: string, despertador: Despertador, texto = '¿Cómo viene todo?') =>
    ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId, texto }), { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador });

  it('se le cuenta lo que hay para resolver y se le ofrecen las funciones del juego, sin que el motor haya elegido a nadie', async () => {
    const repo = await conPedido();
    const d = new DespertadorFalso(() => ({ texto: 'Lo miro.' }));
    await hablar(repo, 'c-p-1', d);
    const entrada = d.entradas[0]!;
    expect(entrada.catalogo.map((f) => f.nombre)).toEqual(expect.arrayContaining(['gastar', 'aceptar-pedido', 'publicar-aviso', 'despedir', 'escribir-al-contacto', 'pedir-prestamo', 'pagar-prestamo', 'contratar', 'cargar-combustible', 'conseguir-nave']));
    expect(new Set(entrada.catalogo.map((f) => f.nombre)).size).toBe(entrada.catalogo.length); // sin repetidos
    expect(d.novedades[0]).toContain('SITUACIÓN DE LA EMPRESA');
    expect(d.novedades[0]).toContain('paga 39000 créditos');
    expect(d.novedades[0]).toContain('AVISOS: no hay avisos abiertos');
    // Cada acción que se le ofrece trae los datos que necesita para decidir (una sola vez cada grupo).
    for (const g of ['FINANZAS:', 'EQUIPO:', 'RECURSOS:', 'PEDIDOS:']) expect(d.novedades[0]!.split(g)).toHaveLength(2);
    expect(d.novedades[0]).toContain('DATOS PARA DECIDIR');
  });

  it('si decide aceptar el pedido, el motor lo aplica a su nombre y queda en el registro', async () => {
    const repo = await conPedido();
    const d = new DespertadorFalso(() => ({ texto: 'Listo, lo acepté.', accion: { funcion: 'aceptar-pedido', argumentos: { pedidoId: 'ped-x' } } }));
    await hablar(repo, 'c-p-1', d);
    expect(nucleoDe(repo).mundo.pedidos!['ped-x']).toMatchObject({ estado: 'en-curso', decididoPor: 'p-1' });
  });

  it('si el jefe le pide conseguir a alguien, puede publicar un aviso aunque no haya ningún pedido trabado; el motor valida', async () => {
    const repo = await conPartida();
    const d = new DespertadorFalso(() => ({ texto: 'Ya publiqué el aviso.', accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Ingeniero de sistemas' } } }));
    await hablar(repo, 'c-p-1', d, 'Necesito sumar a alguien de sistemas.');
    expect(d.entradas[0]!.catalogo.map((f) => f.nombre)).toContain('publicar-aviso');
    expect(Object.values(nucleoDe(repo).mundo.avisos ?? {})).toMatchObject([{ puesto: 'Ingeniero de sistemas', estado: 'abierto' }]);
    expect([...docs(repo).keys()].some((k) => k.startsWith('eventos/'))).toBe(true);
    const otra = await conPartida();
    await hablar(otra, 'c-p-1', new DespertadorFalso(() => ({ texto: 'Hecho.', accion: { funcion: 'publicar-aviso', argumentos: { puesto: '   ' } } })));
    expect(Object.keys(nucleoDe(otra).mundo.avisos ?? {})).toEqual([]);
  });

  it('una función que no se le ofreció no se aplica, y con un aviso abierto se le cuenta cuál es', async () => {
    const repo = await conPartida();
    await hablar(repo, 'c-p-1', new DespertadorFalso(() => ({ texto: 'Dale.', accion: { funcion: 'contratar', argumentos: { candidatoId: 'p-x' } } })));
    expect(Object.keys(nucleoDe(repo).mundo.avisos ?? {})).toEqual([]);
    const d1 = new DespertadorFalso(() => ({ texto: 'Publicado.', accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } }));
    await hablar(repo, 'c-p-1', d1);
    const d2 = new DespertadorFalso(() => ({ texto: 'Ahí estamos.' }));
    await hablar(repo, 'c-p-1', d2, 'Contame cómo viene lo del aviso.');
    expect(d2.novedades[0]).toContain('AVISOS: abiertos para conseguir gente: Piloto (llegaron 0 de 3)');
  });

  it('en el canal de la empresa también: quien contesta puede actuar', async () => {
    const repo = await conPartida();
    const d = new DespertadorFalso(() => ({ texto: 'Publico el aviso.', accion: { funcion: 'publicar-aviso', argumentos: { puesto: 'Piloto' } } }));
    await ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'ce-e-jugador', texto: 'RRHH, conseguime un piloto.' }), { reloj: { ahora: () => new Date(T0) }, repositorio: repo, huella: huellaSha256, despertador: d });
    expect(Object.values(nucleoDe(repo).mundo.avisos ?? {}).some((a) => a.puesto === 'Piloto')).toBe(true);
  });
});
