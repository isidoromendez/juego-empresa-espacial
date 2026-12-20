import type { Evento, Interes } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { ClasificadorFalso } from './clasificadorFalso.js';

const evento: Evento = { id: 'ev-1', empresaId: 'e-1', enMs: 1000, tipo: 'pedido-nuevo', texto: 'Llegó un pedido nuevo de Selene.' };
const interes = (id: string, texto: string): Interes => ({ id, personaId: 'p-1', clase: 'area', texto, desdeMs: 0 });

describe('clasificador falso', () => {
  it('puntúa cada interés con lo que indica la prueba y guarda lo que recibió', async () => {
    const c = new ClasificadorFalso((_e, i) => (i.texto.includes('pedidos') ? 0.9 : 0.1));
    const r = await c.clasificar({ evento, intereses: [interes('i-1', 'todo lo de pedidos'), interes('i-2', 'contratación')] });
    expect(r.puntajes).toEqual({ 'i-1': 0.9, 'i-2': 0.1 });
    expect(c.llamadas).toHaveLength(1);
  });

  it('valida la entrada y la salida con el contrato', async () => {
    const c = new ClasificadorFalso(() => 2);
    await expect(c.clasificar({ evento, intereses: [interes('i-1', 'x')] })).rejects.toThrow();
    await expect(new ClasificadorFalso().clasificar({ evento, intereses: [] })).rejects.toThrow();
  });
});
