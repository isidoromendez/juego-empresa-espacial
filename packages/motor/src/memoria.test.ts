import { describe, expect, it } from 'vitest';
import {
  MAX_DATOS_POR_MIEMBRO,
  MAX_LARGO_DEL_TEXTO,
  MemoriaInvalida,
  agregarDato,
  conMemoria,
  estaVigente,
  memoriaDe,
  memoriasDe,
  porPrecedencia,
  quitarDato,
  vigentes,
  type DatoDeMemoria,
  type MemoriaDeMiembro,
} from './memoria.js';
import { crearNucleoVacio } from './nucleo.js';

const HORA = 3_600_000;
const vacia: MemoriaDeMiembro = { personaId: 'p-orbital', datos: [] };
const dato = (id: string, extra: Partial<DatoDeMemoria> = {}): DatoDeMemoria => ({ id, clase: 'criterio', texto: `dato ${id}`, origen: 'dueno-en-chat', desdeMs: 0, ...extra });

describe('memoria de un miembro', () => {
  it('un mundo sin memorias (anterior a este cambio) se lee como vacío', () => {
    const { mundo } = crearNucleoVacio(1, Date.parse('2026-12-17T12:00:00Z'));
    expect(memoriasDe(mundo)).toEqual({});
    expect(memoriaDe(mundo, 'p-orbital')).toEqual({ personaId: 'p-orbital', datos: [] });
  });

  it('guarda y recupera la memoria de un miembro sin tocar a los demás', () => {
    const { mundo } = crearNucleoVacio(1, Date.parse('2026-12-17T12:00:00Z'));
    const m = agregarDato(vacia, dato('c1', { texto: 'los pedidos chicos aceptalos vos' }), 0);
    const guardado = conMemoria(conMemoria(mundo, { personaId: 'p-otro', datos: [dato('x')] }), m);
    expect(memoriaDe(guardado, 'p-orbital').datos.map((d) => d.id)).toEqual(['c1']);
    expect(memoriaDe(guardado, 'p-otro').datos.map((d) => d.id)).toEqual(['x']);
    expect(mundo.memorias).toBeUndefined();
  });

  it('un dato con el mismo id lo reemplaza (así se corrige)', () => {
    const m1 = agregarDato(vacia, dato('c1', { texto: 'aceptá los chicos' }), 0);
    const m2 = agregarDato(m1, dato('c1', { texto: 'no aceptes ninguno hasta nuevo aviso' }), HORA);
    expect(m2.datos).toHaveLength(1);
    expect(m2.datos[0]!.texto).toBe('no aceptes ninguno hasta nuevo aviso');
  });

  it('quitar un dato lo borra', () => {
    const m = agregarDato(agregarDato(vacia, dato('a'), 0), dato('b'), 0);
    expect(quitarDato(m, 'a').datos.map((d) => d.id)).toEqual(['b']);
  });

  it('un dato vence: vale desde su inicio hasta su vencimiento', () => {
    const d = dato('r1', { clase: 'postura', desdeMs: 10 * HORA, venceMs: 20 * HORA });
    expect(estaVigente(d, 9 * HORA)).toBe(false);
    expect(estaVigente(d, 10 * HORA)).toBe(true);
    expect(estaVigente(d, 20 * HORA)).toBe(false);
    expect(estaVigente(dato('sin-vencimiento'), 1e12)).toBe(true);
  });

  it('vigentes filtra por clase y deja afuera lo vencido', () => {
    const m = [dato('c1'), dato('p1', { clase: 'postura', venceMs: 5 * HORA }), dato('k1', { clase: 'costumbre' })].reduce((acc, d) => agregarDato(acc, d, 0), vacia);
    expect(vigentes(m, 10 * HORA).map((d) => d.id)).toEqual(['c1', 'k1']);
    expect(vigentes(m, 10 * HORA, 'costumbre').map((d) => d.id)).toEqual(['k1']);
    expect(vigentes(m, HORA, 'postura').map((d) => d.id)).toEqual(['p1']);
  });

  it('rechaza datos vacíos, demasiado largos, que vencen antes de empezar o con demasiada estructura', () => {
    expect(() => agregarDato(vacia, dato('a', { texto: '   ' }), 0)).toThrow(MemoriaInvalida);
    expect(() => agregarDato(vacia, dato('a', { texto: 'x'.repeat(MAX_LARGO_DEL_TEXTO + 1) }), 0)).toThrow(/caracteres/);
    expect(() => agregarDato(vacia, dato('a', { desdeMs: 5, venceMs: 5 }), 0)).toThrow(/vence antes/);
    const estructura = Object.fromEntries(Array.from({ length: 9 }, (_, i) => [`k${i}`, i]));
    expect(() => agregarDato(vacia, dato('a', { estructura }), 0)).toThrow(/claves/);
    expect(() => agregarDato(vacia, dato(''), 0)).toThrow(/id/);
  });

  describe('tope de datos por miembro', () => {
    const llena = (clase: DatoDeMemoria['clase'], venceMs?: number): MemoriaDeMiembro =>
      Array.from({ length: MAX_DATOS_POR_MIEMBRO }, (_, i) => dato(`d${i}`, { clase, desdeMs: i * HORA, ...(venceMs !== undefined ? { venceMs } : {}) })).reduce((m, d) => agregarDato(m, d, 0), vacia);

    it('no pasa del tope: descarta primero lo vencido', () => {
      const m = agregarDato(llena('recuerdo', 100 * HORA), dato('nuevo', { desdeMs: 200 * HORA }), 200 * HORA);
      expect(m.datos).toHaveLength(1);
      expect(m.datos[0]!.id).toBe('nuevo');
    });

    it('si nada venció, descarta el recuerdo más viejo y conserva los criterios', () => {
      const base = [...llena('criterio').datos.slice(1), dato('r-viejo', { clase: 'recuerdo', desdeMs: -5 * HORA })].reduce((m, d) => agregarDato(m, d, 0), vacia);
      expect(base.datos).toHaveLength(MAX_DATOS_POR_MIEMBRO);
      const m = agregarDato(base, dato('nuevo', { desdeMs: 100 * HORA }), 100 * HORA);
      expect(m.datos).toHaveLength(MAX_DATOS_POR_MIEMBRO);
      expect(m.datos.some((d) => d.id === 'r-viejo')).toBe(false);
      expect(m.datos.some((d) => d.id === 'nuevo')).toBe(true);
    });

    it('si todo son criterios, descarta el más viejo pero nunca el que se acaba de agregar', () => {
      const m = agregarDato(llena('criterio'), dato('nuevo', { desdeMs: -50 * HORA }), 0);
      expect(m.datos).toHaveLength(MAX_DATOS_POR_MIEMBRO);
      expect(m.datos.some((d) => d.id === 'nuevo')).toBe(true);
      expect(m.datos.some((d) => d.id === 'd0')).toBe(false);
    });
  });

  it('en un choque, lo último que dijo el dueño manda; después el lineamiento, el miembro y el valor por defecto', () => {
    const datos = [
      dato('defecto', { origen: 'por-defecto', desdeMs: 9 * HORA }),
      dato('miembro', { origen: 'miembro', desdeMs: 8 * HORA }),
      dato('lineamiento', { origen: 'lineamiento', desdeMs: 7 * HORA }),
      dato('viejo', { origen: 'dueno-en-chat', desdeMs: 1 * HORA }),
      dato('ultimo', { origen: 'dueno-en-chat', desdeMs: 5 * HORA }),
    ];
    expect(porPrecedencia(datos).map((d) => d.id)).toEqual(['ultimo', 'viejo', 'lineamiento', 'miembro', 'defecto']);
  });
});
