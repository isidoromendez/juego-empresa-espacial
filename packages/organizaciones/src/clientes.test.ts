import { nuevoAzar } from '@light-delay/comun';
import { describe, expect, it } from 'vitest';
import { clientesPropuestosValidos, sortearClientes } from './clientes.js';

describe('clientes sorteados al nacer', () => {
  it('mundos distintos traen clientes distintos, y la misma semilla los mismos', () => {
    const de = (semilla: number) => sortearClientes(nuevoAzar(semilla), 5).clientes;
    expect(de(1)).toEqual(de(1));
    expect(new Set(Array.from({ length: 10 }, (_, i) => JSON.stringify(de(i)))).size).toBe(10);
  });

  it('el primero que consume algo nace con poca reserva y todos piden envíos dentro de sus topes', () => {
    for (let semilla = 0; semilla < 30; semilla++) {
      const { clientes } = sortearClientes(nuevoAzar(semilla), 4);
      const b = clientes.find((c) => c.comercio.consume.length)!.comercio.consume[0]!;
      expect(b.inicialKg / b.porDia).toBeLessThan(12);
      for (const c of clientes) expect(c.comercio.pedidoMinKg).toBeLessThan(c.comercio.pedidoMaxKg);
    }
  });

  it('usa lo que propuso la IA si sirve y completa el resto; los números son suyos', () => {
    const propuestos = clientesPropuestosValidos([
      { nombre: 'Mineras del Mare', rubro: 'minería', cultura: 'Directa.', sitio: 'luna', consume: ['víveres'], produce: ['regolito'] },
      { nombre: '<raro>', rubro: 'x', cultura: 'y', sitio: 'luna', consume: ['a'], produce: [] },
      { nombre: 'Mi Empresa', rubro: 'minería', cultura: 'Directa.', sitio: 'luna', consume: ['víveres'], produce: [] },
    ], ['mi empresa']);
    expect(propuestos.map((c) => c.nombre)).toEqual(['Mineras del Mare']);
    const { clientes } = sortearClientes(nuevoAzar(3), 4, propuestos);
    expect(clientes).toHaveLength(4);
    expect(clientes[0]!.comercio.consume[0]!.porDia).toBeGreaterThan(0);
  });
});
