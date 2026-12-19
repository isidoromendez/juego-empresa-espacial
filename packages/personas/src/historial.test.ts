import { describe, expect, it } from 'vitest';
import { HechoInvalido, MAX_LARGO_DE_ETIQUETA, MAX_POR_SUJETO, MAX_RECIENTES, MAX_TOTALES, anotarHecho, conHistorial, contadorDe, historialDe } from './historial.js';

const vacio = historialDe({}, 'p-1');
const hecho = (extra: Partial<Parameters<typeof anotarHecho>[1]> = {}) => ({ enMs: 1000, clase: 'acierto' as const, area: 'pedidos', ...extra });

describe('el historial de resultados', () => {
  it('un mundo sin historiales se lee como vacío', () => {
    expect(vacio).toEqual({ personaId: 'p-1', totales: {}, porSujeto: {}, recientes: [] });
  });

  it('cuenta por clase y área, y por sujeto cuando lo hay', () => {
    let h = anotarHecho(vacio, hecho({ sujeto: 'e-selene' }));
    h = anotarHecho(h, hecho({ sujeto: 'e-selene' }));
    h = anotarHecho(h, hecho({ sujeto: 'e-otro' }));
    h = anotarHecho(h, hecho({ clase: 'dudoso' }));
    expect(contadorDe(h, 'acierto', 'pedidos')).toBe(3);
    expect(contadorDe(h, 'acierto', 'pedidos', 'e-selene')).toBe(2);
    expect(contadorDe(h, 'dudoso', 'pedidos')).toBe(1);
    expect(contadorDe(h, 'error', 'pedidos')).toBe(0);
  });

  it('sirve para cualquier miembro: un área nueva es solo una etiqueta', () => {
    const h = anotarHecho(vacio, hecho({ clase: 'error', area: 'contrataciones' }));
    expect(contadorDe(h, 'error', 'contrataciones')).toBe(1);
  });

  it('guarda solo los últimos hechos, del más viejo al más nuevo', () => {
    let h = vacio;
    for (let i = 0; i < MAX_RECIENTES + 5; i++) h = anotarHecho(h, hecho({ enMs: i }));
    expect(h.recientes).toHaveLength(MAX_RECIENTES);
    expect(h.recientes[0]!.enMs).toBe(5);
    expect(h.recientes.at(-1)!.enMs).toBe(MAX_RECIENTES + 4);
    expect(contadorDe(h, 'acierto', 'pedidos')).toBe(MAX_RECIENTES + 5); // los contadores no se pierden
  });

  it('los sujetos tienen tope: al llenarse sale el de menos hechos y los totales no se tocan', () => {
    let h = vacio;
    h = anotarHecho(h, hecho({ sujeto: 'veterano' }));
    h = anotarHecho(h, hecho({ sujeto: 'veterano' }));
    for (let i = 0; i < MAX_POR_SUJETO + 10; i++) h = anotarHecho(h, hecho({ sujeto: `s-${String(i).padStart(3, '0')}` }));
    expect(Object.keys(h.porSujeto)).toHaveLength(MAX_POR_SUJETO);
    expect(contadorDe(h, 'acierto', 'pedidos', 'veterano')).toBe(2); // el que más hechos tiene se queda
    expect(contadorDe(h, 'acierto', 'pedidos')).toBe(MAX_POR_SUJETO + 12);
  });

  it('las áreas también tienen tope', () => {
    let h = vacio;
    for (let i = 0; i < MAX_TOTALES + 7; i++) h = anotarHecho(h, hecho({ area: `area-${i}` }));
    expect(Object.keys(h.totales)).toHaveLength(MAX_TOTALES);
  });

  it('rechaza lo que no es un hecho bien formado', () => {
    for (const malo of [hecho({ clase: 'genial' as never }), hecho({ area: '' }), hecho({ area: 'a'.repeat(MAX_LARGO_DE_ETIQUETA + 1) }), hecho({ area: 'con|barra' }), hecho({ sujeto: 'x|y' }), hecho({ enMs: Number.NaN })]) {
      expect(() => anotarHecho(vacio, malo)).toThrow(HechoInvalido);
    }
  });

  it('se guarda en el mundo por persona sin tocar a las demás', () => {
    const m = conHistorial(conHistorial({}, anotarHecho(vacio, hecho())), anotarHecho(historialDe({}, 'p-2'), hecho({ clase: 'error' })));
    expect(contadorDe(historialDe(m, 'p-1'), 'acierto', 'pedidos')).toBe(1);
    expect(contadorDe(historialDe(m, 'p-2'), 'error', 'pedidos')).toBe(1);
    expect(contadorDe(historialDe(m, 'p-2'), 'acierto', 'pedidos')).toBe(0);
  });

  it('el peor caso (todos los topes llenos) ocupa poco: el mundo vive en un solo documento', () => {
    let h = vacio;
    for (let i = 0; i < MAX_TOTALES; i++) h = anotarHecho(h, hecho({ area: `area-${String(i).padStart(2, '0')}-${'x'.repeat(24)}`, sujeto: `sujeto-${i}-${'y'.repeat(24)}` }));
    for (let i = 0; i < MAX_POR_SUJETO; i++) h = anotarHecho(h, hecho({ sujeto: `cliente-${String(i).padStart(3, '0')}-${'z'.repeat(24)}` }));
    expect(Object.keys(h.porSujeto).length).toBe(MAX_POR_SUJETO);
    const bytes = new TextEncoder().encode(JSON.stringify(h)).length;
    expect(bytes).toBeLessThan(10_000); // 40 miembros llenos serían menos de 400 KB: por eso conviene guardar el historial aparte del núcleo si el mundo crece (docs/decisiones.md)
  });
});
