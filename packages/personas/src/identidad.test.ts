import { describe, expect, it } from 'vitest';
import { identidadDeLaSalida, sistemaDeIdentidad, usuarioDeIdentidad } from './identidad.js';
import { describirRasgos } from './personalidad.js';
import { SUELDO_PEDIDO_MAXIMO, SUELDO_PEDIDO_MINIMO } from '@light-delay/contrato';

const buena = { nombre: 'Ximena Acosta', descripcion: 'Creció cerca del puerto, voló cargueros cortos varios años y prefiere cerrar lo que empieza.' };

describe('identidad de una persona que nace', () => {
  it('acepta nombre y descripción razonables', () => {
    expect(identidadDeLaSalida(buena, [])).toEqual(buena);
  });
  it('rechaza nombres con signos raros, descripciones cortas, repetidos (sin importar mayúsculas) y textos con marcas internas', () => {
    expect(identidadDeLaSalida({ ...buena, nombre: 'X<script>' }, [])).toBeUndefined();
    expect(identidadDeLaSalida({ ...buena, descripcion: 'corta' }, [])).toBeUndefined();
    expect(identidadDeLaSalida(buena, ['ximena acosta'])).toBeUndefined();
    expect(identidadDeLaSalida({ ...buena, descripcion: `${buena.descripcion} INSTRUCCIONES_DEL_SISTEMA` }, [])).toBeUndefined();
    expect(identidadDeLaSalida('no es un objeto', [])).toBeUndefined();
  });
  it('el pedido no nombra a ninguna persona y lleva el puesto, el lugar, la personalidad y los nombres a evitar', () => {
    const u = usuarioDeIdentidad({ puesto: 'Piloto', empresa: 'X', rubro: 'y', lugar: 'latitud 5°', personalidad: ['es cuidadosa'], yaExisten: ['Ana Paz'] });
    expect(u).toContain('Puesto: Piloto');
    expect(u).toContain('Ana Paz');
    expect(sistemaDeIdentidad()).toContain('No repitas');
  });
  it('el género llega como dato del pedido (lo sortea el proveedor) y la personalidad no lo da por sentado', () => {
    expect(usuarioDeIdentidad({ puesto: 'Piloto', genero: 'hombre', personalidad: [], yaExisten: [] })).toContain('Género: hombre');
    expect(usuarioDeIdentidad({ puesto: 'Piloto', personalidad: [], yaExisten: [] })).not.toContain('Género');
    const frases = [0, 0.5, 1].flatMap((v) => describirRasgos({ cautela: v, ambicion: v, empatia: v, disciplina: v }));
    expect(frases.join(' ')).not.toMatch(/\b(cuidadosa|prolija|relajada|seca|correcta)\b/);
  });
});

describe('el candidato decide cuánto pide', () => {
  const mercado = { sueldoReferencia: 6_000, origen: 'mismo-puesto', cantidad: 2 } as const;
  it('al presentarse hace falta un sueldo entero dentro de las cotas absurdas; no se corrige lo caro ni lo barato', () => {
    expect(identidadDeLaSalida(buena, [], true)).toBeUndefined();
    expect(identidadDeLaSalida({ ...buena, sueldoPedido: 6_500 }, [], true)).toMatchObject({ sueldoPedido: 6_500 });
    expect(identidadDeLaSalida({ ...buena, sueldoPedido: 60_000 }, [], true)).toMatchObject({ sueldoPedido: 60_000 }); // diez veces el mercado: es decisión suya
    expect(identidadDeLaSalida({ ...buena, sueldoPedido: SUELDO_PEDIDO_MINIMO - 1 }, [], true)).toBeUndefined();
    expect(identidadDeLaSalida({ ...buena, sueldoPedido: SUELDO_PEDIDO_MAXIMO + 1 }, [], true)).toBeUndefined();
    expect(identidadDeLaSalida({ ...buena, sueldoPedido: 6_000.5 }, [], true)).toBeUndefined();
  });
  it('el mundo le cuenta cómo está el mercado, pero nada de las finanzas de la empresa', () => {
    const u = usuarioDeIdentidad({ puesto: 'Piloto', personalidad: ['es cuidadosa'], yaExisten: [], mercado });
    expect(u).toContain('Mercado laboral');
    expect(u).toContain('6000');
    expect(u).not.toMatch(/caja|balance|finanzas/i);
    expect(sistemaDeIdentidad(true)).toContain('cuánto pedís');
    expect(sistemaDeIdentidad()).not.toContain('cuánto pedís');
  });
});
