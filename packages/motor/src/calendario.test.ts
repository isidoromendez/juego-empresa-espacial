import { describe, expect, it } from 'vitest';
import { DIA_MS, MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO, MIN_SEPARACION_DE_DESPERTADORES_MS } from '@light-delay/contrato';
import { agendar } from './agenda.js';
import { PARTE_DEL_MIEMBRO, agendarDespertadorPropio, calendarioVisible, despertadoresDe, duenoDelEvento } from './calendario.js';
import { EMPRESA_DEL_JUGADOR, crearPartida } from './partida.js';
import { PAGO_SUELDOS } from './economia.js';
import { LLEGADA_DE_PEDIDO } from './pedidos.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const T0 = Date.parse('2026-12-12T00:00:00Z');
const G = 'p-orbital';
const base = () => crearPartida({ semilla: 5, ahoraMs: T0, duenoUid: 'u', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });

describe('un solo calendario, con dueños', () => {
  it('el dueño de cada evento sale de lo que es, y el jugador no ve despertadores de miembros ni eventos del entorno', () => {
    let n = base();
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === EMPRESA_DEL_JUGADOR)!;
    n = agendar(n, [
      { en: T0 + 5000, tipo: PAGO_SUELDOS, datos: { empresaId: EMPRESA_DEL_JUGADOR } },
      { en: T0 + 6000, tipo: LLEGADA_DE_PEDIDO, datos: { activoId: nave.id } },
      { en: T0 + 7000, tipo: PARTE_DEL_MIEMBRO, datos: { empresaId: EMPRESA_DEL_JUGADOR, personaId: G, desdeMs: T0 } },
      { en: T0 + 8000, tipo: 'cosa-del-entorno' },
    ]);
    expect(duenoDelEvento(n, { tipo: PARTE_DEL_MIEMBRO, datos: { personaId: G } })).toEqual({ tipo: 'miembro', id: G });
    const visibles = calendarioVisible(n, EMPRESA_DEL_JUGADOR).map((e) => e.tipo);
    expect(visibles).toContain(PAGO_SUELDOS);
    expect(visibles).toContain(LLEGADA_DE_PEDIDO);
    expect(visibles).not.toContain(PARTE_DEL_MIEMBRO);
    expect(visibles).not.toContain('cosa-del-entorno');
    expect(calendarioVisible(n, 'e-otra')).toEqual([]);
  });
});

describe('los despertadores propios de un miembro', () => {
  const pide = (n: ReturnType<typeof base>, enMs: number) => agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, enMs, T0);

  it('se agendan a futuro; el pasado y lo demasiado lejano no', () => {
    const n = base();
    const antes = despertadoresDe(n, G).length;
    expect(pide(n, T0 - 1).agendado).toBe(false);
    expect(pide(n, T0 + 100 * DIA_MS).agendado).toBe(false);
    const r = pide(n, T0 + 2 * DIA_MS);
    expect(r.agendado).toBe(true);
    expect(despertadoresDe(r.nucleo, G)).toHaveLength(antes + 1);
  });

  it('hay un tope de pendientes y una separación mínima, que pone el calendario', () => {
    let n = base();
    n = { ...n, agenda: n.agenda.filter((e) => e.tipo !== PARTE_DEL_MIEMBRO) };
    const uno = pide(n, T0 + 2 * DIA_MS);
    expect(pide(uno.nucleo, T0 + 2 * DIA_MS + MIN_SEPARACION_DE_DESPERTADORES_MS - 1).agendado).toBe(false);
    let m = n;
    for (let i = 0; i < MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO; i++) m = pide(m, T0 + (2 + i) * DIA_MS).nucleo;
    expect(despertadoresDe(m, G)).toHaveLength(MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO);
    expect(pide(m, T0 + 20 * DIA_MS).agendado).toBe(false);
  });
});
