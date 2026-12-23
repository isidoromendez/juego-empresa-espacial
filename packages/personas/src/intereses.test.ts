import { MAX_INTERESES_POR_MIEMBRO, MAX_LARGO_DE_INTERES, MAX_VIGENCIA_DE_INTERES_DIAS } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { altaDeInteres, bajaDeInteres, interesesDe, versionDeIntereses } from './intereses.js';
import { MAX_DATOS_POR_MIEMBRO, type MemoriaDeMiembro, MemoriaInvalida, agregarDato } from './memoria.js';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const DIA = 86_400_000;
const vacia: MemoriaDeMiembro = { personaId: 'p-1', datos: [] };

describe('los intereses del miembro', () => {
  it('un interés propio queda en su memoria, con su filtro, y vence solo', () => {
    const m = altaDeInteres(vacia, { id: 'i-1', clase: 'propio', texto: 'Avisame cuando la nave quede libre.', filtro: { entidadTipo: 'activo', entidadId: 'a-1' }, venceMs: T0 + 2 * DIA }, T0);
    expect(interesesDe(m, T0 + 1000)).toEqual([{ id: 'i-1', personaId: 'p-1', clase: 'propio', texto: 'Avisame cuando la nave quede libre.', filtro: { entidadTipo: 'activo', entidadId: 'a-1' }, desdeMs: T0, venceMs: T0 + 2 * DIA }]);
    expect(interesesDe(m, T0 + 3 * DIA)).toEqual([]); // venció
  });

  it('sin vencimiento, uno propio vence al máximo, y si pide más se le recorta', () => {
    const tope = T0 + MAX_VIGENCIA_DE_INTERES_DIAS * DIA;
    expect(interesesDe(altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: 'x' }, T0), T0)[0]!.venceMs).toBe(tope);
    expect(interesesDe(altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: 'x', venceMs: T0 + 1000 * DIA }, T0), T0)[0]!.venceMs).toBe(tope);
  });

  it('uno de área es permanente y sin filtro pasa por el clasificador', () => {
    const [i] = interesesDe(altaDeInteres(vacia, { id: 'a-1', clase: 'area', texto: 'Todo lo que pasa con los pedidos y las naves.', venceMs: T0 + DIA }, T0), T0 + 400 * DIA);
    expect(i).toMatchObject({ clase: 'area' });
    expect(i!.venceMs).toBeUndefined();
    expect(i!.filtro).toBeUndefined();
  });

  it('la baja la hace el miembro y solo toca intereses', () => {
    let m = altaDeInteres(vacia, { id: 'i-1', clase: 'propio', texto: 'x' }, T0);
    m = agregarDato(m, { id: 'c-1', clase: 'costumbre', texto: 'Reporta cada 4 horas.', origen: 'miembro', desdeMs: T0 }, T0);
    expect(bajaDeInteres(m, 'c-1').datos).toHaveLength(2); // una costumbre no se baja como interés
    expect(interesesDe(bajaDeInteres(m, 'i-1'), T0)).toEqual([]);
    expect(bajaDeInteres(m, 'i-1').datos.map((d) => d.id)).toEqual(['c-1']);
  });

  it('corregir un interés con el mismo id lo reemplaza', () => {
    const m = altaDeInteres(altaDeInteres(vacia, { id: 'i-1', clase: 'propio', texto: 'uno' }, T0), { id: 'i-1', clase: 'propio', texto: 'dos' }, T0 + 5);
    expect(interesesDe(m, T0 + 10).map((i) => i.texto)).toEqual(['dos']);
  });

  it('tiene topes: vacío, largo, cantidad, filtro inválido y vencimiento pasado', () => {
    expect(() => altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: '   ' }, T0)).toThrow(MemoriaInvalida);
    expect(() => altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: 'a'.repeat(MAX_LARGO_DE_INTERES + 1) }, T0)).toThrow(MemoriaInvalida);
    expect(() => altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: 'x', filtro: { tipo: '' } }, T0)).toThrow(MemoriaInvalida);
    expect(() => altaDeInteres(vacia, { id: 'i', clase: 'propio', texto: 'x', venceMs: T0 - 1 }, T0)).toThrow(MemoriaInvalida);
    let m = vacia;
    for (let i = 0; i < MAX_INTERESES_POR_MIEMBRO; i++) m = altaDeInteres(m, { id: `i-${i}`, clase: 'propio', texto: `interés ${i}` }, T0);
    expect(() => altaDeInteres(m, { id: 'uno-mas', clase: 'propio', texto: 'x' }, T0)).toThrow(/bajar alguno/);
    expect(altaDeInteres(m, { id: 'i-3', clase: 'propio', texto: 'corregido' }, T0).datos).toHaveLength(MAX_INTERESES_POR_MIEMBRO); // corregir uno existente sí se puede
  });

  it('un dato de interés mal formado se ignora', () => {
    const m = agregarDato(vacia, { id: 'raro', clase: 'interes', texto: 'sin clase', origen: 'miembro', desdeMs: T0 }, T0);
    expect(interesesDe(m, T0)).toEqual([]);
  });

  it('si la memoria se llena, no se pierden los intereses de área antes que lo demás', () => {
    let m = altaDeInteres(vacia, { id: 'area', clase: 'area', texto: 'Lo de mi área.' }, T0);
    for (let i = 0; i < MAX_DATOS_POR_MIEMBRO + 5; i++) m = agregarDato(m, { id: `r-${i}`, clase: 'recuerdo', texto: `recuerdo ${i}`, origen: 'miembro', desdeMs: T0 + i }, T0 + i);
    expect(m.datos).toHaveLength(MAX_DATOS_POR_MIEMBRO);
    expect(interesesDe(m, T0 + 1000).map((i) => i.id)).toEqual(['area']);
  });
});

describe('la versión del conjunto de intereses', () => {
  const con = (...ids: string[]) => ids.reduce((m, id) => altaDeInteres(m, { id, clase: 'propio', texto: `interés ${id}`, venceMs: T0 + DIA }, T0), vacia);

  it('es la misma si no cambió nada, sin importar el orden de alta', () => {
    expect(versionDeIntereses(interesesDe(con('a', 'b'), T0))).toBe(versionDeIntereses(interesesDe(con('a', 'b'), T0)));
    expect(versionDeIntereses(interesesDe(con('a', 'b'), T0))).toBe(versionDeIntereses([...interesesDe(con('a', 'b'), T0)].reverse()));
  });

  it('cambia con un alta, una baja, un cambio de texto y un vencimiento', () => {
    const base = versionDeIntereses(interesesDe(con('a', 'b'), T0));
    expect(versionDeIntereses(interesesDe(con('a', 'b', 'c'), T0))).not.toBe(base);
    expect(versionDeIntereses(interesesDe(bajaDeInteres(con('a', 'b'), 'b'), T0))).not.toBe(base);
    expect(versionDeIntereses(interesesDe(altaDeInteres(con('a', 'b'), { id: 'a', clase: 'propio', texto: 'otra cosa', venceMs: T0 + DIA }, T0), T0))).not.toBe(base);
    expect(versionDeIntereses(interesesDe(con('a', 'b'), T0 + 2 * DIA))).not.toBe(base); // venció todo
  });

  it('un conjunto vacío siempre tiene la misma versión', () => {
    expect(versionDeIntereses([])).toBe(versionDeIntereses(interesesDe(vacia, T0 + 5 * DIA)));
  });
});
