import { describe, expect, it } from 'vitest';
import { crearPartida } from './partida.js';
import { quienAtiende, suscripcionBaseDe, suscripcionesDe, suscriptoresDe } from './suscripciones.js';

const n = () => crearPartida({ semilla: 3, ahoraMs: Date.parse('2026-12-12T22:00:00Z'), duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });

describe('suscripciones por puesto', () => {
  it('la base sale de la tabla del documento: gerente (pedidos y naves), RRHH (gente) y piloto (su nave y el clima)', () => {
    expect(suscripcionBaseDe('Gerente de operaciones')).toEqual(['pedidos', 'naves']);
    expect(suscripcionBaseDe('Jefa de RRHH')).toEqual(['gente']);
    expect(suscripcionBaseDe('Piloto')).toEqual(['su-nave', 'clima-espacial']);
    expect(suscripcionBaseDe('Mecánico')).toEqual([]);
  });

  it('el piloto no atiende los pedidos ni las naves del gerente', () => {
    const { mundo } = n();
    expect(quienAtiende(mundo, 'e-jugador', 'pedidos')?.id).toBe('p-orbital');
    expect(quienAtiende(mundo, 'e-jugador', 'naves')?.id).toBe('p-orbital');
    expect(suscriptoresDe(mundo, 'e-jugador', 'clima-espacial').map((p) => p.id)).toEqual(['p-piloto']);
  });

  it('lo que guardó su memoria manda sobre la base: si el gerente deja los pedidos, los atiende quien se suscribió', () => {
    const { mundo } = n();
    const gerente = mundo.personas['p-orbital']!;
    const cambiada = { ...mundo, personas: { ...mundo.personas, 'p-orbital': { ...gerente, suscripciones: ['naves' as const] }, 'p-piloto': { ...mundo.personas['p-piloto']!, suscripciones: ['pedidos' as const] } } };
    expect(suscripcionesDe(cambiada.personas['p-orbital']!)).toEqual(['naves']);
    expect(quienAtiende(cambiada, 'e-jugador', 'pedidos')?.id).toBe('p-piloto');
    expect(quienAtiende(cambiada, 'e-jugador', 'naves')?.id).toBe('p-orbital');
  });

  it('si nadie está suscripto, no atiende nadie (decide el dueño)', () => {
    const { mundo } = n();
    const todos = Object.fromEntries(Object.entries(mundo.personas).map(([id, p]) => [id, { ...p, suscripciones: [] }]));
    expect(quienAtiende({ ...mundo, personas: todos }, 'e-jugador', 'pedidos')).toBeUndefined();
  });
});
