import { describe, expect, it } from 'vitest';
import { DIA_MS, MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO, MAX_TAREAS_SUMADAS_POR_DESPERTADOR, MIN_SEPARACION_DE_DESPERTADORES_MS } from '@light-delay/contrato';
import { agendar } from './agenda.js';
import { PARTE_DEL_MIEMBRO, agendarDespertadorPropio, calendarioVisible, compromisosDe, despertadoresDe, duenoDelEvento } from './calendario.js';
import { manejadorParteDelMiembro } from './operaciones.js';
import { nuevoAzar } from '@light-delay/comun';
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

  const sinPartes = () => {
    const n = base();
    return { ...n, agenda: n.agenda.filter((e) => e.tipo !== PARTE_DEL_MIEMBRO) };
  };
  const tareas = (n: ReturnType<typeof base>) => despertadoresDe(n, G).map((e) => ({ en: e.en, ...(e.datos as { nota?: string; tambien?: unknown }) }));

  it('si ya tiene uno muy cerca, no rechaza: suma la tarea a ese despertador, con la hora que pidió', () => {
    const uno = agendarDespertadorPropio(sinPartes(), G, EMPRESA_DEL_JUGADOR, T0 + 2 * DIA_MS, T0, T0, 'Mirar los informes');
    const pedida = T0 + 2 * DIA_MS + MIN_SEPARACION_DE_DESPERTADORES_MS - 1;
    const r = agendarDespertadorPropio(uno.nucleo, G, EMPRESA_DEL_JUGADOR, pedida, T0, T0, 'Avisarle al jefe');
    expect(r.agendado).toBe(true);
    expect(r.sumadoAMs).toBe(T0 + 2 * DIA_MS);
    expect(despertadoresDe(r.nucleo, G)).toHaveLength(1);
    expect(tareas(r.nucleo)[0]).toMatchObject({ nota: 'Mirar los informes', tambien: [{ pedidaMs: pedida, nota: 'Avisarle al jefe' }] });
  });

  it('si no hay lugar para otro, suma al más cercano en el tiempo, sea anterior o posterior a la hora pedida', () => {
    let n = sinPartes();
    for (let i = 0; i < MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO; i++) n = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + (2 + 10 * i) * DIA_MS, T0, T0, `tarea ${i}`).nucleo;
    expect(despertadoresDe(n, G)).toHaveLength(MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO);
    // despertadores a los días 2, 12 y 22
    const despues = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + 10 * DIA_MS, T0, T0, 'pedida para el día 10'); // el más cercano es el del día 12, posterior
    expect(despues.sumadoAMs).toBe(T0 + 12 * DIA_MS);
    const antes = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + 15 * DIA_MS, T0, T0, 'pedida para el día 15'); // el más cercano es el del día 12, anterior
    expect(antes.sumadoAMs).toBe(T0 + 12 * DIA_MS);
    const lejos = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + 40 * DIA_MS, T0, T0, 'pedida para el día 40');
    expect(lejos.sumadoAMs).toBe(T0 + 22 * DIA_MS);
    expect(despertadoresDe(lejos.nucleo, G)).toHaveLength(MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO);
    expect(compromisosDe(lejos.nucleo, G, T0).filter((c) => c.pedidaMs !== undefined)).toEqual([{ en: T0 + 22 * DIA_MS, nota: 'pedida para el día 40', pedidaMs: T0 + 40 * DIA_MS }]);
  });

  it('si el pedido no trae nota no hay nada que sumar (ya lo van a despertar) y hay un tope de tareas por despertador', () => {
    const uno = agendarDespertadorPropio(sinPartes(), G, EMPRESA_DEL_JUGADOR, T0 + 2 * DIA_MS, T0, T0, 'primera');
    const sinNota = agendarDespertadorPropio(uno.nucleo, G, EMPRESA_DEL_JUGADOR, T0 + 2 * DIA_MS + 1000, T0);
    expect(sinNota.agendado).toBe(true);
    expect(sinNota.nucleo).toBe(uno.nucleo);
    let n = uno.nucleo;
    for (let i = 0; i < MAX_TAREAS_SUMADAS_POR_DESPERTADOR; i++) n = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + 2 * DIA_MS + 1000 * (i + 1), T0, T0, `extra ${i}`).nucleo;
    const lleno = agendarDespertadorPropio(n, G, EMPRESA_DEL_JUGADOR, T0 + 2 * DIA_MS + 9000, T0, T0, 'una más');
    expect(lleno.agendado).toBe(false);
  });

  it('el despertador llega con todas las tareas juntas', () => {
    const uno = agendarDespertadorPropio(sinPartes(), G, EMPRESA_DEL_JUGADOR, T0 + 3_600_000, T0, T0, 'Mirar los informes');
    const r = agendarDespertadorPropio(uno.nucleo, G, EMPRESA_DEL_JUGADOR, T0 + 3_700_000, T0, T0, 'Avisarle al jefe');
    const [e] = despertadoresDe(r.nucleo, G);
    const { nucleo } = { nucleo: r.nucleo };
    const manejado = manejadorParteDelMiembro({ mundo: nucleo.mundo, evento: { ...e!, id: 'x' } as never, azar: nuevoAzar(1) } as never);
    expect(manejado.mundo.despertadores?.[G]).toMatchObject({ nota: 'Mirar los informes', tambien: [{ pedidaMs: T0 + 3_700_000, nota: 'Avisarle al jefe' }] });
  });
});
