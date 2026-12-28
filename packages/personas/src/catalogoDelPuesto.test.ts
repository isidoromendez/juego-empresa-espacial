import { describe, expect, it } from 'vitest';
import { funcionesDeLaSalida } from './area.js';
import { catalogoDelPuesto, memoriaVacia, MOTIVO_NO_ES_DE_TU_PUESTO } from './ficha.js';

const cat = [
  { nombre: 'aceptar-pedido', estado: 'disponible' },
  { nombre: 'pedir-prestamo', estado: 'disponible' },
  { nombre: 'escribir-al-contacto', estado: 'disponible' },
];
const ofrecidas = cat.map((f) => ({ nombre: f.nombre, descripcion: 'x' }));

describe('catálogo del puesto', () => {
  it('sin lista marcada o con "todas" no toca nada', () => {
    expect(catalogoDelPuesto(cat, { memoria: memoriaVacia('p') }, 1)).toEqual(cat);
    expect(catalogoDelPuesto(cat, { memoria: memoriaVacia('p'), funcionesPropias: 'todas' }, 1)).toEqual(cat);
  });
  it('lo que no es del puesto sale no disponible con motivo', () => {
    const r = catalogoDelPuesto(cat, { memoria: memoriaVacia('p'), funcionesPropias: ['escribir-al-contacto'] }, 1);
    expect(r.map((f) => f.estado)).toEqual(['no-disponible', 'no-disponible', 'disponible']);
    expect(r[0]!.motivoNoDisponible).toBe(MOTIVO_NO_ES_DE_TU_PUESTO);
  });
  it('el jefe lo habilita con un criterio vigente y vuelve a estar disponible', () => {
    const memoria = { personaId: 'p', datos: [{ id: 'c', clase: 'criterio' as const, texto: 'Aceptá vos los pedidos', estructura: { habilita: 'aceptar-pedido' }, origen: 'dueno-en-chat' as const, desdeMs: 0 }] };
    const r = catalogoDelPuesto(cat, { memoria, funcionesPropias: [] }, 1);
    expect(r.map((f) => f.estado)).toEqual(['disponible', 'no-disponible', 'no-disponible']);
  });
  it('lo que marca el modelo: solo nombres que existen; todas si marcó todas; sin lista, undefined', () => {
    expect(funcionesDeLaSalida({ interes: 'x'.repeat(30), funciones: ['escribir-al-contacto', 'inventada'] }, ofrecidas)).toEqual(['escribir-al-contacto']);
    expect(funcionesDeLaSalida({ interes: 'x'.repeat(30), funciones: cat.map((f) => f.nombre) }, ofrecidas)).toBe('todas');
    expect(funcionesDeLaSalida({ interes: 'x'.repeat(30), funciones: ['inventada'] }, ofrecidas)).toEqual([]); // ninguna es de su puesto
    expect(funcionesDeLaSalida({ interes: 'x'.repeat(30) }, ofrecidas)).toBeUndefined();
  });
});
