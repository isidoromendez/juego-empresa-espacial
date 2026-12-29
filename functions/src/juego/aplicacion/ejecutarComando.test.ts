import { EMPRESA_DEL_JUGADOR, VERSION_API, mundoDe, nuevaIdempotencia, validarProyeccion } from '@light-delay/modelo';
import { describe, expect, it } from 'vitest';
import { EMPRESA_DEL_JUGADOR as EMPRESA_MOTOR } from '@light-delay/motor';
import { huellaSha256 } from '../adaptadores/huella/sha256.js';
import { RepositorioEnMemoria } from '../adaptadores/memoria/repositorioEnMemoria.js';
import type { Reloj } from '../puertos/reloj.js';
import type { ErrorDeComando} from './ejecutarComando.js';
import { ejecutarComando } from './ejecutarComando.js';

const reloj: Reloj = { ahora: () => new Date('2026-12-12T22:00:00.000Z') };
const deps = (repositorio = new RepositorioEnMemoria()) => ({ reloj, repositorio, huella: huellaSha256 });
const clave = (n = 3) => nuevaIdempotencia(1_800_000_000_000, new Uint8Array(10).fill(n));
const pedido = (cmd: unknown = { tipo: 'ping' }, n = 3) => ({ idempotencia: clave(n), versionApi: VERSION_API, cmd });
const crear = { tipo: 'crearPartida', nombreEmpresa: 'Astilleros del Plata', rubro: 'turismo espacial', induccion: false };

async function codigoDeError(p: Promise<unknown>): Promise<string> {
  try {
    await p;
  } catch (e) {
    return (e as ErrorDeComando).codigo;
  }
  return 'sin-error';
}

describe('ejecutarComando', () => {
  it('responde pong con el usuario y la hora del reloj', async () => {
    expect(await ejecutarComando('u1', pedido(), deps())).toEqual({ tipo: 'pong', uid: 'u1', ahora: '2026-12-12T22:00:00.000Z' });
  });

  it('rechaza si no hay usuario', async () => {
    expect(await codigoDeError(ejecutarComando(undefined, pedido(), deps()))).toBe('no-autenticado');
  });

  it('rechaza un pedido inválido', async () => {
    for (const malo of [null, {}, pedido({ tipo: 'otro' }), { ...pedido(), versionApi: 9 }, pedido({ ...crear, rubro: '' })]) {
      expect(await codigoDeError(ejecutarComando('u1', malo, deps()))).toBe('pedido-invalido');
    }
  });
});

describe('sin una IA que ande no se juega', () => {
  const sinIA = { ...deps(), iaDelJugador: async () => ({ ok: false as const, motivo: 'Cargá tu API key.' }) };
  it('no se crea la empresa ni se escribe al equipo, y no queda nada creado', async () => {
    const repo = new RepositorioEnMemoria();
    expect(await codigoDeError(ejecutarComando('u1', pedido(crear), { ...sinIA, repositorio: repo }))).toBe('no-permitido');
    expect(await codigoDeError(ejecutarComando('u1', pedido({ tipo: 'enviarMensaje', canalId: 'c-p1', texto: 'hola' }), { ...sinIA, repositorio: repo }))).toBe('no-permitido');
    expect(repo.mundos.size).toBe(0);
  });
  it('lo que no necesita IA sigue andando, y con IA que anda se crea', async () => {
    expect((await ejecutarComando('u1', pedido(), sinIA)).tipo).toBe('pong');
    expect((await ejecutarComando('u1', pedido(crear), { ...deps(), iaDelJugador: async () => ({ ok: true as const }) })).tipo).toBe('partida-creada');
  });
});

describe('adelantarReloj (solo administradores)', () => {
  const adelantar = { tipo: 'adelantarReloj', minutos: 90 };

  it('sin la dependencia de pruebas se niega', async () => {
    expect(await codigoDeError(ejecutarComando('u1', pedido(adelantar), deps()))).toBe('no-permitido');
  });

  it('con la dependencia suma el desfase y lo devuelve', async () => {
    const pedidos: number[] = [];
    const r = await ejecutarComando('u1', pedido(adelantar), { ...deps(), pruebas: { adelantarReloj: async (_uid, ms) => (pedidos.push(ms), ms) } });
    expect(r).toEqual({ tipo: 'reloj-adelantado', desfaseMs: 90 * 60_000 });
    expect(pedidos).toEqual([90 * 60_000]);
  });

  it('rechaza minutos fuera de rango', async () => {
    for (const minutos of [0, -5, 1.5, 60 * 24 * 11]) {
      expect(await codigoDeError(ejecutarComando('u1', pedido({ tipo: 'adelantarReloj', minutos }), { ...deps(), pruebas: { adelantarReloj: async () => 0 } }))).toBe('pedido-invalido');
    }
  });
});

describe('crearPartida', () => {
  it('crea el mundo completo, solo legible por su dueño, con proyecciones válidas', async () => {
    const repo = new RepositorioEnMemoria();
    const r = await ejecutarComando('u1', pedido(crear), deps(repo));
    expect(r).toEqual({ tipo: 'partida-creada', mundoId: mundoDe('u1') });
    const m = repo.mundos.get(mundoDe('u1'))!;
    expect(m.miembros).toEqual(['u1']);
    expect(m.proyecciones.get('empresas/e-jugador')).toMatchObject({ nombre: 'Astilleros del Plata', duenoUid: 'u1' });
    expect(m.proyecciones.has('empresas/e-jugador/activos/a-nave')).toBe(true);
    for (const [ruta, datos] of m.proyecciones) expect(validarProyeccion(ruta, datos), ruta).toEqual({ ok: true });
  });

  it('reintentar no crea otro mundo ni lo cambia', async () => {
    const repo = new RepositorioEnMemoria();
    await ejecutarComando('u1', pedido(crear), deps(repo));
    const antes = repo.escrituras;
    expect(await ejecutarComando('u1', pedido(crear), deps(repo))).toEqual({ tipo: 'partida-creada', mundoId: mundoDe('u1') });
    expect(await ejecutarComando('u1', pedido({ ...crear, nombreEmpresa: 'Otra' }, 4), deps(repo))).toMatchObject({ tipo: 'partida-creada' });
    expect(repo.escrituras).toBe(antes);
  });

  it('cada persona tiene su propio mundo', async () => {
    const repo = new RepositorioEnMemoria();
    await ejecutarComando('u1', pedido(crear, 1), deps(repo));
    await ejecutarComando('u2', pedido(crear, 2), deps(repo));
    expect([...repo.mundos.keys()].sort()).toEqual([mundoDe('u1'), mundoDe('u2')]);
  });
});

describe('contrato entre capas', () => {
  it('el motor y el modelo coinciden en el id de la empresa del jugador', () => {
    expect(EMPRESA_MOTOR).toBe(EMPRESA_DEL_JUGADOR);
  });
});

describe('tiempo del juego', () => {
  it('el modelo (para mostrar) y el motor (para calcular) usan el mismo desfase', async () => {
    const { DESFASE_ANIOS, aInstanteJuego } = await import('@light-delay/motor');
    const { DESFASE_ANIOS_JUEGO, aInstanteJuegoVista } = await import('@light-delay/modelo');
    expect(DESFASE_ANIOS_JUEGO).toBe(DESFASE_ANIOS);
    const t = Date.parse('2026-12-12T22:00:00Z');
    expect(aInstanteJuegoVista(t)).toBe(aInstanteJuego(t));
  });
});
