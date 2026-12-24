import { describe, expect, it } from 'vitest';
import { areaDeLaSalida, sistemaDeArea, usuarioDeArea } from './area.js';

describe('interés de área escrito por el modelo', () => {
  it('acepta un texto con sentido y lo recorta', () => {
    expect(areaDeLaSalida({ interes: '  Pedidos que entran, naves que salen y vuelven, y lo que se cobra.  ' })).toBe('Pedidos que entran, naves que salen y vuelven, y lo que se cobra.');
  });
  it('rechaza lo que no sirve: vacío, corto, largo, sin la clave o con las marcas del sistema', () => {
    expect(areaDeLaSalida({ interes: '' })).toBeUndefined();
    expect(areaDeLaSalida({ interes: 'corto' })).toBeUndefined();
    expect(areaDeLaSalida({ interes: 'x'.repeat(301) })).toBeUndefined();
    expect(areaDeLaSalida({ otra: 'cosa que sí es larga y no sirve' })).toBeUndefined();
    expect(areaDeLaSalida(null)).toBeUndefined();
  });
  it('el pedido lleva el puesto, la empresa y el rubro', () => {
    expect(usuarioDeArea({ puesto: 'Piloto', empresa: 'Astilleros', rubro: 'transporte orbital' })).toBe('Puesto: Piloto\nEmpresa: Astilleros\nRubro: transporte orbital');
    expect(sistemaDeArea()).toMatch(/primera persona/);
  });
});
