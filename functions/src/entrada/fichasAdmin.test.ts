import { type FichaDelProveedor, historialVacio } from '@light-delay/personas';
import { describe, expect, it } from 'vitest';
import { seccionesDeLaFicha } from './fichasAdmin.js';

const T0 = Date.parse('2026-12-25T12:00:00Z');

describe('la ficha del proveedor para administración', () => {
  it('muestra quién es (con lo oculto), las relaciones, la memoria con su vigencia, el historial y el JSON completo', () => {
    const ficha = {
      personaId: 'p-1',
      nombre: 'Yara',
      estado: 'activa',
      creadaEnMs: T0,
      descripcion: 'Meticulosa',
      rasgos: { cautela: 0.8, ambicion: 0.4, empatia: 0.5, disciplina: 0.7, sociabilidad: 0.5, curiosidad: 0.5, paciencia: 0.5, responsabilidad: 0.5 },
      defectos: [],
      relaciones: { 'e-jugador': { confianza: 0.3, lealtad: 0.5, roces: 0.1 } },
      memoria: {
        personaId: 'p-1',
        datos: [
          { id: 'd1', clase: 'criterio', texto: 'Avisar antes de gastar', origen: 'dueno-en-chat', desdeMs: T0 - 1000 },
          { id: 'd2', clase: 'recuerdo', texto: 'Ya vencido', origen: 'miembro', desdeMs: T0 - 5000, venceMs: T0 - 1 },
        ],
      },
      historial: { ...historialVacio('p-1'), totales: { 'acierto|pedidos': 2 } },
    } as unknown as FichaDelProveedor;
    const s = seccionesDeLaFicha(ficha, T0);
    const titulos = s.map((x) => x.titulo);
    expect(titulos).toContain('Memoria (2 datos)');
    const memoria = s.find((x) => x.titulo.startsWith('Memoria'))!;
    expect(memoria.filas[0]!.valor).toBe('Avisar antes de gastar');
    expect(memoria.filas[1]!.etiqueta).toContain('NO VIGENTE');
    expect(s.find((x) => x.titulo.includes('relaciones'))!.filas[0]!.etiqueta).toBe('e-jugador');
    expect(s.at(-1)!.filas[0]!.valor).toContain('"personaId": "p-1"');
    expect(s[0]!.filas.some((f) => f.etiqueta?.startsWith('Rasgos'))).toBe(true);
  });
});
