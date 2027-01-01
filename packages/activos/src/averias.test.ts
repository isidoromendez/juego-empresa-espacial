import { describe, expect, it } from 'vitest';
import { conAverias, fallasDeUnUso, serieConFallas } from './averias.js';
import type { Serie, Unidad } from './tipos.js';

const serie = { id: 's', astilleroId: 'a', nombre: 'S', capacidades: ['propulsion'], masaSecaKg: 1, empujeN: 1, ispS: 400, tanqueKg: 1000, bodegaKg: 1000, deltaVDeDisenoMs: 1, precioDeLista: 1 } as const satisfies Serie;
const unidad: Unidad = { id: 'u-1', serieId: 's', duenoId: 'x', condicion: 0.7, combustibleKg: 1000, historial: [], defectos: [
  { componente: 'motor', probabilidadPorUso: 0.02, gravedad: 0.2, reparableABordo: false, repuestosKg: 100 },
  { componente: 'tanque', probabilidadPorUso: 0.02, gravedad: 0.25, reparableABordo: true, repuestosKg: 50 },
] };

describe('fallas por el uso', () => {
  it('salen de los defectos de la unidad: pocas, distintas y siempre iguales para el mismo uso', () => {
    const usos = Array.from({ length: 2000 }, (_, i) => fallasDeUnUso(unidad, `uso-${i}`, 0, 1));
    const conFalla = usos.filter((f) => f.length);
    expect(conFalla.length).toBeGreaterThan(40);
    expect(conFalla.length).toBeLessThan(250);
    expect(new Set(conFalla.flat().map((f) => f.componente))).toEqual(new Set(['motor', 'tanque']));
    expect(fallasDeUnUso(unidad, 'uso-7', 0, 1)).toEqual(usos[7]);
    expect(fallasDeUnUso({ ...unidad, defectos: [] }, 'uso-7', 0, 1)).toEqual([]);
  });

  it('cada una tiene su efecto, y lo roto no vuelve a romperse', () => {
    const todo = conAverias(unidad, unidad.defectos.map((d, i) => ({ id: `a${i}`, componente: d.componente, gravedad: d.gravedad, reparableABordo: d.reparableABordo, repuestosKg: d.repuestosKg, desdeMs: 0 })), 0);
    expect(todo.combustibleKg).toBe(750);
    expect(serieConFallas(serie, todo).ispS).toBe(320);
    expect(Array.from({ length: 500 }, (_, i) => fallasDeUnUso(todo, `u${i}`, 0, 1)).flat()).toEqual([]);
  });
});
