import { describe, expect, it } from 'vitest';
import { type MensajeVista, type UltimoMensaje, haySinLeer, horaDeLista, iniciales, ordenarFilas, recortarVentana, textoDeIntegrantes, vistaPrevia } from './canal.js';

const msg = (i: number): MensajeVista => ({ id: `m${i}`, de: 'persona', texto: `t${i}`, txMs: i, rxMs: i, ackMs: i, demoraMs: 0, visibleDesdeMs: i });
const ult = (de: 'jugador' | 'persona', ms: number, texto = 'hola', nombre?: string): UltimoMensaje => ({ de, texto, visibleDesdeMs: ms, ...(nombre ? { nombre } : {}) });

describe('la lista de canales', () => {
  it('lo sin leer va arriba; después lo más reciente; sin mensajes al final por nombre', () => {
    const filas = [
      { titulo: 'B', ultimo: ult('persona', 100), sinLeer: false },
      { titulo: 'A', ultimo: ult('persona', 300), sinLeer: false },
      { titulo: 'C', ultimo: ult('persona', 50), sinLeer: true },
      { titulo: 'Z', ultimo: null, sinLeer: false },
      { titulo: 'Y', ultimo: null, sinLeer: false },
    ];
    expect(ordenarFilas(filas).map((f) => f.titulo)).toEqual(['C', 'A', 'B', 'Y', 'Z']);
  });

  it('sin leer: lo último lo escribió otro y llegó después de la última lectura', () => {
    expect(haySinLeer(ult('persona', 200), 100)).toBe(true);
    expect(haySinLeer(ult('persona', 100), 100)).toBe(false);
    expect(haySinLeer(ult('jugador', 200), 100)).toBe(false);
    expect(haySinLeer(null, 0)).toBe(false);
  });

  it('la vista previa dice quién escribió y se corta en una línea', () => {
    expect(vistaPrevia(ult('jugador', 1, 'Dale\nvamos'))).toBe('Vos: Dale vamos');
    expect(vistaPrevia(ult('persona', 1, 'ok', 'Sora'))).toBe('Sora: ok');
    expect(vistaPrevia(ult('persona', 1, 'x'.repeat(200)), 20)).toHaveLength(20);
    expect(vistaPrevia(null)).toBe('Sin mensajes todavía');
  });

  it('la hora: hoy la hora, ayer "ayer", antes el día y el mes', () => {
    const ahora = new Date(2030, 9, 26, 15, 0).getTime();
    expect(horaDeLista(new Date(2030, 9, 26, 9, 5).getTime(), ahora)).toBe('09:05');
    expect(horaDeLista(new Date(2030, 9, 25, 22, 0).getTime(), ahora)).toBe('ayer');
    expect(horaDeLista(new Date(2030, 9, 1, 8, 0).getTime(), ahora)).toMatch(/^0?1\/10$/);
  });

  it('las iniciales salen de las dos primeras palabras', () => {
    expect(iniciales('Sora Takahashi')).toBe('ST');
    expect(iniciales('Sora Takahashi ↔ Celeste Arismendi')).toBe('ST');
    expect(iniciales('Hielo del Mare')).toBe('HD');
    expect(iniciales('···')).toBe('?');
  });

  it('los integrantes: vos primero si participás; si no, solo ellos', () => {
    const gente = [{ nombre: 'Sora', puesto: 'Asistente' }, { nombre: 'Celeste', puesto: '' }];
    expect(textoDeIntegrantes(gente, true)).toBe('Vos, Sora (Asistente), Celeste');
    expect(textoDeIntegrantes(gente, false)).toBe('Sora (Asistente), Celeste');
  });
});

describe('la ventana de mensajes', () => {
  it('descarta los más viejos y avisa que hay más arriba', () => {
    const todos = Array.from({ length: 10 }, (_, i) => msg(i));
    const r = recortarVentana(todos, 4);
    expect(r.mensajes.map((m) => m.id)).toEqual(['m6', 'm7', 'm8', 'm9']);
    expect(r.descartoAlgo).toBe(true);
    expect(recortarVentana(todos, 10).descartoAlgo).toBe(false);
  });
});
