import { describe, expect, it } from 'vitest';
import { enteroEntre } from '@light-delay/comun';
import {
  agendar,
  avanzar,
  estadoInicial,
  proximoEvento,
  type Manejadores,
} from './agenda.js';

const DIA = 86_400_000;
const T0 = Date.parse('2026-12-12T00:00:00Z');

interface Mundo {
  readonly caja: number;
  readonly bitacora: readonly string[];
}

const reglas: Manejadores<Mundo> = {
  anotar: ({ mundo, evento, azar }) => ({
    mundo: { ...mundo, bitacora: [...mundo.bitacora, (evento.datos as { texto: string }).texto] },
    azar,
  }),
  sueldo: ({ mundo, evento, azar }) => ({
    mundo: { ...mundo, caja: mundo.caja - 1000, bitacora: [...mundo.bitacora, 'sueldo'] },
    azar,
    nuevos: [{ en: evento.en + DIA, tipo: 'sueldo' }],
    salidas: [{ tipo: 'aviso', datos: 'sueldos pagados' }],
  }),
  tirada: ({ mundo, azar }) => {
    const s = enteroEntre(azar, 1, 6);
    return { mundo: { ...mundo, bitacora: [...mundo.bitacora, `dado ${s.valor}`] }, azar: s.azar };
  },
};
const inicial = () => estadoInicial<Mundo>(2026, T0, { caja: 150_000, bitacora: [] });

describe('agenda', () => {
  it('procesa los eventos vencidos en orden de instante, no de carga', () => {
    let e = inicial();
    e = agendar(e, [
      { en: T0 + 2 * DIA, tipo: 'anotar', datos: { texto: 'tercero' } },
      { en: T0 + 1 * DIA, tipo: 'anotar', datos: { texto: 'segundo' } },
      { en: T0 + 1000, tipo: 'anotar', datos: { texto: 'primero' } },
    ]);
    const r = avanzar(e, T0 + 3 * DIA, reglas);
    expect(r.estado.mundo.bitacora).toEqual(['primero', 'segundo', 'tercero']);
    expect(r.estado.avanzadoHasta).toBe(T0 + 3 * DIA);
    expect(r.estado.agenda).toEqual([]);
    expect(r.completo).toBe(true);
  });

  it('en el mismo instante respeta el orden en que se agendaron', () => {
    let e = inicial();
    e = agendar(e, [
      { en: T0 + 10, tipo: 'anotar', datos: { texto: 'a' } },
      { en: T0 + 10, tipo: 'anotar', datos: { texto: 'b' } },
      { en: T0 + 10, tipo: 'anotar', datos: { texto: 'c' } },
    ]);
    expect(avanzar(e, T0 + 10, reglas).estado.mundo.bitacora).toEqual(['a', 'b', 'c']);
  });

  it('avanzar 3 días con sueldo diario: 3 cobros, la agenda queda con el cuarto y es reproducible', () => {
    const e = agendar(inicial(), [{ en: T0 + DIA, tipo: 'sueldo' }]);
    const r1 = avanzar(e, T0 + 3 * DIA, reglas);
    const r2 = avanzar(e, T0 + 3 * DIA, reglas);
    expect(r1.estado.mundo.caja).toBe(147_000);
    expect(r1.procesados).toHaveLength(3);
    expect(r1.salidas).toHaveLength(3);
    expect(proximoEvento(r1.estado)).toBe(T0 + 4 * DIA);
    expect(r2).toEqual(r1);
  });

  it('lo que está después de `hasta` no se toca', () => {
    const e = agendar(inicial(), [{ en: T0 + 5 * DIA, tipo: 'anotar', datos: { texto: 'x' } }]);
    const r = avanzar(e, T0 + DIA, reglas);
    expect(r.procesados).toHaveLength(0);
    expect(r.estado.agenda).toHaveLength(1);
    expect(r.estado.avanzadoHasta).toBe(T0 + DIA);
  });

  it('el azar pasa de un evento al siguiente: igual que sortear a mano', () => {
    const e = agendar(inicial(), [
      { en: T0 + 1, tipo: 'tirada' },
      { en: T0 + 2, tipo: 'tirada' },
      { en: T0 + 3, tipo: 'tirada' },
    ]);
    const r = avanzar(e, T0 + 10, reglas);
    expect(r.estado.azar.contador).toBe(3);
    let a = e.azar;
    const esperado: string[] = [];
    for (let i = 0; i < 3; i++) {
      const s = enteroEntre(a, 1, 6);
      esperado.push(`dado ${s.valor}`);
      a = s.azar;
    }
    expect(r.estado.mundo.bitacora).toEqual(esperado);
  });

  it('avanzar por tandas da lo mismo que avanzar de una vez', () => {
    const e = agendar(inicial(), [{ en: T0 + DIA, tipo: 'sueldo' }, { en: T0 + 5, tipo: 'tirada' }]);
    const todo = avanzar(e, T0 + 30 * DIA, reglas);
    let actual = e;
    let llamadas = 0;
    let procesados = 0;
    for (;;) {
      const r = avanzar(actual, T0 + 30 * DIA, reglas, { maxEventos: 4 });
      actual = r.estado;
      procesados += r.procesados.length;
      llamadas++;
      if (r.completo) break;
    }
    expect(llamadas).toBeGreaterThan(1);
    expect(procesados).toBe(todo.procesados.length);
    expect(actual).toEqual(todo.estado);
  });

  it('no muta el estado de entrada', () => {
    const e = agendar(inicial(), [{ en: T0 + 1, tipo: 'anotar', datos: { texto: 'a' } }]);
    const copia = JSON.parse(JSON.stringify(e)) as typeof e;
    avanzar(e, T0 + 100, reglas);
    expect(e).toEqual(copia);
  });

  it('rechaza avanzar hacia atrás, agendar en el pasado y tipos sin manejador', () => {
    const e = inicial();
    expect(() => avanzar(e, T0 - 1, reglas)).toThrow(RangeError);
    expect(() => agendar(e, [{ en: T0 - 1, tipo: 'anotar' }])).toThrow(RangeError);
    const raro = agendar(e, [{ en: T0 + 1, tipo: 'inexistente' }]);
    expect(() => avanzar(raro, T0 + 2, reglas)).toThrow(/inexistente/);
  });

  it('un manejador no puede agendar antes de su propio instante', () => {
    const malo: Manejadores<Mundo> = {
      x: ({ mundo, evento, azar }) => ({ mundo, azar, nuevos: [{ en: evento.en - 1, tipo: 'x' }] }),
    };
    const e = agendar(inicial(), [{ en: T0 + 10, tipo: 'x' }]);
    expect(() => avanzar(e, T0 + 20, malo)).toThrow(RangeError);
  });
});
