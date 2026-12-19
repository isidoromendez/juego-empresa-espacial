import { EsquemaLectura, aplanarEstructura, ejemploDeEstructura, sistemaDeLectura } from './contextoIA.js';
import { describe, expect, it } from 'vitest';


describe('estructura de una postura en la lectura', () => {
  it('si el modelo anida las condiciones y acciones, se aplanan con punto', () => {
    expect(aplanarEstructura({ familia: 'pedidos', cuando: { cliente: 'e-selene' }, hace: { nivel: 'consultar' } })).toEqual({ familia: 'pedidos', 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' });
    const r = EsquemaLectura.parse({ propuestas: [{ tipo: 'postura', estructura: { familia: 'pedidos', cuando: { cliente: 'e-selene' }, hace: { nivel: 'consultar' } }, texto: 'Con Selene, consultar.' }] });
    expect(r.propuestas[0]).toMatchObject({ estructura: { 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' } });
  });

  it('las claves planas pasan tal cual', () => {
    expect(aplanarEstructura({ familia: 'pedidos', 'cuando.cliente': 'x' })).toEqual({ familia: 'pedidos', 'cuando.cliente': 'x' });
  });

  it('el prompt incluye un ejemplo plano armado con el catálogo', () => {
    const ejemplo = JSON.parse(ejemploDeEstructura()) as Record<string, unknown>;
    expect(ejemplo['familia']).toBe('pedidos');
    expect(Object.keys(ejemplo).every((k) => k === 'familia' || k.includes('.'))).toBe(true);
    expect(sistemaDeLectura()).toContain(ejemploDeEstructura());
  });
});
