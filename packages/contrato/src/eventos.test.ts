import { describe, expect, it } from 'vitest';
import { EntradaDeClasificar, Evento, Interes, SalidaDeClasificar, cumpleFiltro } from './eventos.js';
import { MAX_INTERESES_POR_CLASIFICACION } from './topes.js';

const evento: Evento = { id: 'ev-1', empresaId: 'e-1', enMs: 1000, tipo: 'nave-libre', entidad: { tipo: 'nave', id: 'a-nave' }, estado: 'libre', texto: 'La nave LN-CG-0001 aterrizó y quedó libre.' };
const interes = (id: string, extra: Partial<Interes> = {}): Interes => ({ id, personaId: 'p-1', clase: 'propio', texto: 'cuando la nave quede libre', desdeMs: 0, venceMs: 5000, ...extra });

describe('filtro exacto', () => {
  it('cumple solo si coinciden todos los campos presentes', () => {
    expect(cumpleFiltro(evento, { entidadId: 'a-nave', estado: 'libre' })).toBe(true);
    expect(cumpleFiltro(evento, { entidadId: 'a-nave', estado: 'ocupada' })).toBe(false);
    expect(cumpleFiltro(evento, { tipo: 'nave-libre', entidadTipo: 'nave' })).toBe(true);
  });

  it('sin filtro o con filtro vacío no cumple: ese interés pasa por el clasificador', () => {
    expect(cumpleFiltro(evento, undefined)).toBe(false);
    expect(cumpleFiltro(evento, {})).toBe(false);
  });

  it('un evento sin entidad no cumple un filtro por entidad', () => {
    const { entidad: _e, ...sinEntidad } = evento;
    void _e;
    expect(cumpleFiltro(sinEntidad, { entidadId: 'a-nave' })).toBe(false);
  });
});

describe('contrato del clasificador', () => {
  it('valida eventos e intereses y rechaza textos vacíos o demasiado largos', () => {
    expect(Evento.safeParse(evento).success).toBe(true);
    expect(Evento.safeParse({ ...evento, texto: '' }).success).toBe(false);
    expect(Interes.safeParse(interes('i-1', { texto: 'x'.repeat(301) })).success).toBe(false);
  });

  it('la entrada pide al menos un interés y respeta el tope por llamada', () => {
    expect(EntradaDeClasificar.safeParse({ evento, intereses: [] }).success).toBe(false);
    const muchos = Array.from({ length: MAX_INTERESES_POR_CLASIFICACION + 1 }, (_, i) => interes(`i-${i}`));
    expect(EntradaDeClasificar.safeParse({ evento, intereses: muchos }).success).toBe(false);
    expect(EntradaDeClasificar.safeParse({ evento, intereses: muchos.slice(0, MAX_INTERESES_POR_CLASIFICACION) }).success).toBe(true);
  });

  it('los puntajes son probabilidades entre 0 y 1', () => {
    expect(SalidaDeClasificar.safeParse({ puntajes: { 'i-1': 0.99 } }).success).toBe(true);
    expect(SalidaDeClasificar.safeParse({ puntajes: { 'i-1': 1.2 } }).success).toBe(false);
  });
});
