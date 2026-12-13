import { describe, expect, it } from 'vitest';
import { extraerJson } from './modeloGemini.js';

describe('extraerJson', () => {
  it('toma el JSON limpio', () => expect(extraerJson('{"texto":"hola"}')).toEqual({ texto: 'hola' }));
  it('lo saca de un bloque de código', () => expect(extraerJson('```json\n{"texto":"hola","propuestas":[]}\n```')).toEqual({ texto: 'hola', propuestas: [] }));
  it('falla si no hay JSON', () => expect(() => extraerJson('no sé')).toThrow());
});
