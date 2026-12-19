import { describe, expect, it } from 'vitest';
import { EntradaDeCrear, EntradaDeDespertar, FichaPublica, SalidaDeDespertar } from './personas.js';
import { MAX_NOVEDADES_POR_DESPERTAR } from './topes.js';

const identidad = { clienteId: 'juego', mundoId: 'm-1' };
const despertar = {
  identidad,
  personaId: 'p-1',
  duenoId: 'e-jugador',
  idempotencia: 'abcdefgh1234',
  ahoraMs: 1_000,
  motivo: { tipo: 'mensaje-del-dueno', origen: 'dueno', detalle: 'Hola' },
  novedades: [{ origen: 'tercero', texto: 'Un candidato escribió algo' }],
  rol: 'Gerente de operaciones',
  catalogo: [{ nombre: 'aceptar-pedido', descripcion: 'Acepta un pedido', estado: 'no-disponible', motivoNoDisponible: 'No hay pedidos abiertos' }],
};

describe('contrato del proveedor de personas', () => {
  it('acepta un despertar válido, con funciones no disponibles marcadas', () => {
    expect(EntradaDeDespertar.safeParse(despertar).success).toBe(true);
  });

  it('rechaza un origen desconocido y un motivo inventado', () => {
    expect(EntradaDeDespertar.safeParse({ ...despertar, novedades: [{ origen: 'admin', texto: 'x' }] }).success).toBe(false);
    expect(EntradaDeDespertar.safeParse({ ...despertar, motivo: { tipo: 'otro', origen: 'dueno' } }).success).toBe(false);
  });

  it('rechaza demasiadas novedades y textos desmedidos', () => {
    const muchas = Array.from({ length: MAX_NOVEDADES_POR_DESPERTAR + 1 }, () => ({ origen: 'tercero', texto: 'x' }));
    expect(EntradaDeDespertar.safeParse({ ...despertar, novedades: muchas }).success).toBe(false);
    expect(EntradaDeDespertar.safeParse({ ...despertar, novedades: [{ origen: 'tercero', texto: 'x'.repeat(5000) }] }).success).toBe(false);
  });

  it('pide idempotencia, identidad de mundo y rol', () => {
    expect(EntradaDeDespertar.safeParse({ ...despertar, idempotencia: 'corto' }).success).toBe(false);
    expect(EntradaDeDespertar.safeParse({ ...despertar, identidad: { clienteId: 'juego' } }).success).toBe(false);
    expect(EntradaDeDespertar.safeParse({ ...despertar, rol: '' }).success).toBe(false);
  });

  it('la salida lleva una acción o una pregunta al dueño, nunca las dos', () => {
    const base = { idempotencia: 'abcdefgh1234' };
    expect(SalidaDeDespertar.safeParse({ ...base, accion: { funcion: 'aceptar-pedido', argumentos: { pedido: 'p-9' } } }).success).toBe(true);
    expect(SalidaDeDespertar.safeParse({ ...base, preguntaAlDueno: { pregunta: '¿Acepto?' } }).success).toBe(true);
    expect(SalidaDeDespertar.safeParse({ ...base, accion: { funcion: 'a', argumentos: {} }, preguntaAlDueno: { pregunta: '¿?' } }).success).toBe(false);
  });

  it('la ficha pública no tiene lugar para rasgos ni números de relación', () => {
    const ficha = FichaPublica.parse({ personaId: 'p-1', nombre: 'Marina', estado: 'activa', relacion: 'Te tiene confianza.', rasgos: { empatia: 0.9 }, confianza: 0.4 });
    expect(Object.keys(ficha)).not.toContain('rasgos');
    expect(Object.keys(ficha)).not.toContain('confianza');
  });

  it('crear acepta lo mínimo y rechaza nombre vacío', () => {
    expect(EntradaDeCrear.safeParse({ identidad, idempotencia: 'abcdefgh1234', nombre: 'Marina', rol: 'RRHH' }).success).toBe(true);
    expect(EntradaDeCrear.safeParse({ identidad, idempotencia: 'abcdefgh1234', nombre: '', rol: 'RRHH' }).success).toBe(false);
  });
});
