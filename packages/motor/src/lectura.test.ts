import { describe, expect, it } from 'vitest';
import { type Nucleo } from './nucleo.js';
import { LECTURA_CADA_MS, anotarHecho, cerrarLectura, contadorDe, conHistorial, historialDe, lecturaDebida } from '@light-delay/personas';
import { MAX_PROPUESTAS_POR_LECTURA, type PropuestaDeLectura, aplicarLectura, hastaDeLectura, miembrosParaLeer } from './lectura.js';
import { memoriaDe, vigentes } from '@light-delay/personas';
import { crearPartida } from './partida.js';
import { MAX_POSTURAS_POR_MIEMBRO } from '@light-delay/personas';
import { claveDeCaso, casoValido } from '@light-delay/personas';

const DIA = 86_400_000;
const T0 = Date.parse('2026-12-01T00:00:00Z');
const G = 'p-orbital';

function conHechos(n: Nucleo, cuantos: number, desdeMs = T0): Nucleo {
  let h = historialDe(n.mundo, G);
  for (let i = 0; i < cuantos; i++) h = anotarHecho(h, { enMs: desdeMs + i * 1000, clase: i % 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
  return { ...n, mundo: conHistorial(n.mundo, h) };
}
const base = (): Nucleo => crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const postura = (cliente: string, nivel = 'consultar'): PropuestaDeLectura => ({ tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': cliente, 'hace.nivel': nivel }, texto: `con ${cliente}, ${nivel}` });
const AHORA = T0 + 8 * DIA;

describe('cuándo toca leer', () => {
  it('hacen falta 3 hechos nuevos y una semana', () => {
    expect(lecturaDebida(historialDe(conHechos(base(), 2).mundo, G), AHORA)).toBe(false);
    expect(lecturaDebida(historialDe(conHechos(base(), 3).mundo, G), T0 + 3 * DIA)).toBe(false);
    expect(lecturaDebida(historialDe(conHechos(base(), 3).mundo, G), T0 + LECTURA_CADA_MS + 5000)).toBe(true);
  });

  it('después de leer no vuelve a tocar hasta que haya hechos nuevos y pase otra semana', () => {
    const h = cerrarLectura(historialDe(conHechos(base(), 4).mundo, G), T0 + 10_000, AHORA);
    expect(h.recientes).toEqual([]);
    expect(lecturaDebida(h, AHORA + 30 * DIA)).toBe(false);
    let h2 = h;
    for (let i = 0; i < 3; i++) h2 = anotarHecho(h2, { enMs: AHORA + 1000 + i, clase: 'acierto', area: 'pedidos' });
    expect(lecturaDebida(h2, AHORA + 2 * DIA)).toBe(false);
    expect(lecturaDebida(h2, AHORA + LECTURA_CADA_MS + 5000)).toBe(true);
  });

  it('cerrar la lectura descarta lo leído, conserva los contadores y no retrocede', () => {
    const h0 = historialDe(conHechos(base(), 4).mundo, G);
    const h = cerrarLectura(h0, T0 + 2000, AHORA);
    expect(h.recientes.map((x) => x.enMs)).toEqual([T0 + 3000]);
    expect(h.totales).toEqual(h0.totales);
    expect(h.porSujeto).toEqual(h0.porSujeto);
    expect(cerrarLectura(h, T0 + 500, AHORA - DIA).leidoHastaMs).toBe(T0 + 2000);
  });

  it('solo le toca al gerente de operaciones de la empresa del jugador', () => {
    expect(miembrosParaLeer(conHechos(base(), 3), AHORA)).toEqual([G]);
    expect(miembrosParaLeer(base(), AHORA)).toEqual([]);
  });
});

describe('aplicar lo que propuso la lectura', () => {
  const listo = () => conHechos(base(), 5);
  const hasta = (n: Nucleo) => hastaDeLectura(n, G);

  it('guarda la postura, avanza la marca y descarta lo leído', () => {
    const n = listo();
    const r = aplicarLectura(n, G, [postura('e-selene')], hasta(n), AHORA);
    expect(r.aplicadas).toHaveLength(1);
    const d = vigentes(memoriaDe(r.nucleo.mundo, G), AHORA, 'postura');
    expect(d).toHaveLength(1);
    expect(d[0]).toMatchObject({ origen: 'miembro', clase: 'postura' });
    const h = historialDe(r.nucleo.mundo, G);
    expect(h.recientes).toEqual([]);
    expect(h.leidoHastaMs).toBe(hasta(n));
    expect(contadorDe(h, 'acierto', 'pedidos')).toBe(3);
  });

  it('una postura inválida se rechaza con su motivo, pero la lectura igual se da por hecha', () => {
    const n = listo();
    const mala: PropuestaDeLectura = { tipo: 'postura', estructura: { familia: 'pedidos', 'hace.umbral': 5_000_000 }, texto: 'x' };
    const r = aplicarLectura(n, G, [mala, postura('e-selene')], hasta(n), AHORA);
    expect(r.rechazadas).toHaveLength(1);
    expect(r.aplicadas).toHaveLength(1);
    expect(historialDe(r.nucleo.mundo, G).recientes).toEqual([]);
    expect(aplicarLectura(n, G, [mala], hasta(n), AHORA).nucleo.mundo.memorias?.[G]).toBeUndefined();
  });

  it('decir lo mismo de nuevo corrige la postura en vez de sumar otra', () => {
    const n = listo();
    const a = aplicarLectura(n, G, [postura('e-selene', 'consultar')], hasta(n), AHORA).nucleo;
    const b = aplicarLectura(a, G, [postura('e-selene', 'aceptar-solo')], hasta(n), AHORA + 1).nucleo;
    const d = vigentes(memoriaDe(b.mundo, G), AHORA + 2, 'postura');
    expect(d).toHaveLength(1);
    expect(d[0]!.estructura!['hace.nivel']).toBe('aceptar-solo');
  });

  it('hay un tope de posturas por miembro: sale la más vieja', () => {
    let n = listo();
    for (let i = 0; i < MAX_POSTURAS_POR_MIEMBRO + 3; i++) n = aplicarLectura(n, G, [postura(`e-c${i}`)], hasta(n), AHORA + i * 1000).nucleo;
    const d = memoriaDe(n.mundo, G).datos.filter((x) => x.clase === 'postura');
    expect(d).toHaveLength(MAX_POSTURAS_POR_MIEMBRO);
    expect(d.some((x) => x.id.includes('e-c0'))).toBe(false);
    expect(d.some((x) => x.id.includes(`e-c${MAX_POSTURAS_POR_MIEMBRO + 2}`))).toBe(true);
  });

  it('las posturas vencidas se descartan al guardar', () => {
    const n = listo();
    const a = aplicarLectura(n, G, [{ ...postura('e-viejo'), vigenciaDias: 1 }], hasta(n), AHORA).nucleo;
    const b = aplicarLectura(a, G, [postura('e-nuevo')], hasta(n), AHORA + 5 * DIA).nucleo;
    expect(memoriaDe(b.mundo, G).datos.map((x) => x.id).join()).not.toContain('e-viejo');
  });

  it('una lectura ajusta la relación una sola vez y con el tope de siempre', () => {
    const n = listo();
    const antes = n.mundo.personas[G]!.relaciones['e-jugador']!.confianza;
    const r = aplicarLectura(n, G, [{ tipo: 'ajustar-relacion', confianza: 0.9 }, { tipo: 'ajustar-relacion', confianza: 0.9 }], hasta(n), AHORA);
    expect(r.aplicadas).toHaveLength(1);
    expect(r.rechazadas).toHaveLength(1);
    expect(r.nucleo.mundo.personas[G]!.relaciones['e-jugador']!.confianza - antes).toBeLessThanOrEqual(0.1 + 1e-9);
  });

  it('aplica pocas propuestas por lectura', () => {
    const n = listo();
    const muchas = Array.from({ length: MAX_PROPUESTAS_POR_LECTURA + 2 }, (_, i) => postura(`e-m${i}`));
    const r = aplicarLectura(n, G, muchas, hasta(n), AHORA);
    expect(r.aplicadas).toHaveLength(MAX_PROPUESTAS_POR_LECTURA);
    expect(r.rechazadas).toHaveLength(2);
  });

  it('no lee a quien no es del equipo del jugador', () => {
    const n = listo();
    const ajeno = n.mundo.personas['p-selene']!;
    const r = aplicarLectura(n, ajeno.id, [postura('e-selene')], 0, AHORA);
    expect(r.aplicadas).toHaveLength(0);
    expect(memoriaDe(r.nucleo.mundo, ajeno.id).datos).toEqual([]);
  });
});

describe('con mucha actividad', () => {
  it('la semana de espera no se reinicia porque los hechos recientes se renuevan (tope de 10)', () => {
    let h = historialDe(base().mundo, G);
    for (let i = 0; i < 40; i++) h = anotarHecho(h, { enMs: T0 + i * 4 * 3_600_000, clase: 'acierto', area: 'pedidos' }); // uno cada 4 horas, ~6,5 días
    expect(h.recientes).toHaveLength(10);
    expect(lecturaDebida(h, T0 + 6 * DIA)).toBe(false);
    expect(lecturaDebida(h, T0 + 7 * DIA + 1000)).toBe(true);
  });
});

describe('casos que ninguna familia cubre', () => {
  const caso: PropuestaDeLectura = { tipo: 'caso-no-cubierto', area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' };

  it('un caso armado con piezas del catálogo se anota, sin tocar el mundo, y la lectura se cierra', () => {
    const n = conHechos(base(), 5);
    const r = aplicarLectura(n, G, [caso], hastaDeLectura(n, G), AHORA);
    expect(r.casos.map(claveDeCaso)).toEqual(['riesgo|clima-espacial|prioridad-de-trabajo']);
    expect(memoriaDe(r.nucleo.mundo, G).datos).toEqual([]);
    expect(historialDe(r.nucleo.mundo, G).recientes).toEqual([]);
  });

  it('el texto libre no entra: una pieza fuera del catálogo se rechaza', () => {
    const n = conHechos(base(), 5);
    for (const mala of [{ ...caso, area: 'Selene me debe 40000 créditos' }, { ...caso, disparador: undefined }, { ...caso, cambio: 'x'.repeat(500) }]) {
      const r = aplicarLectura(n, G, [mala as PropuestaDeLectura], hastaDeLectura(n, G), AHORA);
      expect(r.casos).toEqual([]);
      expect(r.rechazadas).toHaveLength(1);
    }
    expect(casoValido({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'otro', extra: 'x' } as never)).toEqual({ area: 'riesgo', disparador: 'clima-espacial', cambio: 'otro' });
  });

  it('una lectura deja un solo caso', () => {
    const n = conHechos(base(), 5);
    const r = aplicarLectura(n, G, [caso, { ...caso, area: 'gente' }], hastaDeLectura(n, G), AHORA);
    expect(r.casos).toHaveLength(1);
    expect(r.rechazadas).toHaveLength(1);
  });
});
