import { describe, expect, it } from 'vitest';
import { identidadDeLaSalida, sistemaDeIdentidad, usuarioDeIdentidad } from './identidad.js';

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
});
