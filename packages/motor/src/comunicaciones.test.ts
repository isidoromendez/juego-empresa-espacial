import { describe, expect, it } from 'vitest';
import { aQuienLeToca, marcarLeidoCanal, noLeidosDelCanal, idDeCanal, personaDeCanal, planificarMensaje, RESPUESTA_MAX_S, RESPUESTA_MIN_S } from './comunicaciones.js';
import { crearPartida } from './motorDePrueba.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T22:00:00Z');
const n = () => crearPartida({ semilla: 3, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });

describe('comunicaciones', () => {
  it('a alguien en la Luna la señal tarda ~1,3 s (ida) y el ACK vuelve otro tanto', () => {
    const { plan } = planificarMensaje(n(), 'p-selene', T0);
    expect(plan.demoraMs).toBeGreaterThan(1100);
    expect(plan.demoraMs).toBeLessThan(1500);
    expect(plan.rxMs).toBe(T0 + plan.demoraMs);
    expect(plan.ackMs).toBe(T0 + 2 * plan.demoraMs);
  });

  it('en la misma Tierra la demora es de unos pocos ms', () => {
    const { plan } = planificarMensaje(n(), 'p-piloto', T0);
    expect(plan.demoraMs).toBeLessThan(100);
  });

  it('la respuesta sale después de recibir y llega un Δt más tarde', () => {
    const { plan } = planificarMensaje(n(), 'p-selene', T0);
    const r = plan.respuesta;
    expect(r.envioMs - plan.rxMs).toBeGreaterThanOrEqual(RESPUESTA_MIN_S * 1000);
    expect(r.envioMs - plan.rxMs).toBeLessThanOrEqual(RESPUESTA_MAX_S * 1000);
    expect(r.llegadaMs - r.envioMs).toBe(plan.demoraMs);
  });

  it('es determinístico y avanza el azar', () => {
    const a = planificarMensaje(n(), 'p-selene', T0);
    const b = planificarMensaje(n(), 'p-selene', T0);
    expect(a).toEqual(b);
    expect(a.azar.contador).toBeGreaterThan(n().azar.contador);
  });

  it('persona inexistente da error, y los canales se nombran por persona', () => {
    expect(() => planificarMensaje(n(), 'nadie', T0)).toThrow(RangeError);
    expect(idDeCanal('p-1')).toBe('c-p-1');
    expect(personaDeCanal('c-p-1')).toBe('p-1');
    expect(personaDeCanal('x')).toBeNull();
  });
});

describe('aQuienLeToca (canal de la empresa)', () => {
  it('toca a quien se nombra, por nombre o por puesto, y a nadie si no se nombra a nadie', () => {
    const nucleo = n();
    expect(aQuienLeToca(nucleo, 'e-jugador', 'Tomás, ¿cómo vas?', 3)).toEqual(['p-orbital']);
    expect(aQuienLeToca(nucleo, 'e-jugador', 'Piloto, preparate', 3)).toEqual(['p-piloto']);
    expect(aQuienLeToca(nucleo, 'e-jugador', 'Buen día a todos', 3)).toEqual([]);
  });
  it('respeta el tope', () => {
    expect(aQuienLeToca(n(), 'e-jugador', 'Tomás y Lucía y piloto', 1)).toHaveLength(1);
  });
});

describe('noLeidosDelCanal', () => {
  it('solo cuenta lo que ya le llegó, después de lo último que leyó, sin sus propios mensajes y con tope', () => {
    const nucleo = n();
    const ms = (m: number) => T0 + m * 60_000;
    const mensajes = [
      { deId: 'jugador', deNombre: 'Jefe', texto: 'a', txMs: ms(0) },
      { deId: 'p-piloto', deNombre: 'Lucía', texto: 'propio', txMs: ms(1) },
      { deId: 'jugador', deNombre: 'Jefe', texto: 'b', txMs: ms(5) },
      { deId: 'jugador', deNombre: 'Jefe', texto: 'futuro', txMs: ms(500) },
    ];
    expect(noLeidosDelCanal(nucleo, 'p-piloto', mensajes, ms(60), 30).map((m) => m.texto)).toEqual(['a', 'b']);
    expect(noLeidosDelCanal(nucleo, 'p-piloto', mensajes, ms(60), 1).map((m) => m.texto)).toEqual(['b']);
    const leyo = marcarLeidoCanal(nucleo, new Map([['p-piloto', ms(3)]]));
    expect(noLeidosDelCanal(leyo, 'p-piloto', mensajes, ms(60), 30).map((m) => m.texto)).toEqual(['b']);
  });
});
