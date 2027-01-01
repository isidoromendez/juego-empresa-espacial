import { describe, expect, it } from 'vitest';
import { agendar } from './agenda.js';
import { conMemoria, type DatoDeMemoria } from '@light-delay/personas';
import { avanzarMundo } from './mundo.js';
import type { Nucleo, Pedido } from './nucleo.js';
import { crearPartida } from './motorDePrueba.js';
import { aceptarPedido, DESCARGA_MS, origenDe, PEDIDO_VENCE, pedidosDe, REVISION_DE_PEDIDO } from './pedidos.js';
import { PARTE_DEL_MIEMBRO } from './calendario.js';
import { agendarDespertadorPropio } from './calendario.js';
import { aplicarMensajeDeMiembro, aplicarParteDelMiembro, despertadoresPendientes, hechosParaElParte, aplicarDecisionDeNave, aplicarDecisionDelGerente, navesEsperandoDecision, puedeActuarEn } from './operaciones.js';
import { hechosDe } from './resultados.js';
import type { HechoPendiente } from './nucleo.js';
import { EQUIPO_DE_PRUEBA } from './equipoDePrueba.js';

const historialDe = hechosDe;
const contadorDe = (hs: readonly HechoPendiente[], clase: string, area: string, sujeto?: string): number => hs.filter((h) => h.clase === clase && h.area === area && (sujeto === undefined || h.sujeto === sujeto)).length;

const HORA = 3_600_000;
const T0 = Date.parse('2026-12-12T00:00:00Z');
const GERENTE = 'p-orbital';

const criterio = (estructura: Record<string, unknown>): DatoDeMemoria => ({ id: 'c', clase: 'criterio', texto: 'lo que dijo el dueño', estructura, origen: 'dueno-en-chat', desdeMs: T0 });

/** La empresa con su gerente de operaciones, con los rasgos y el criterio que se le den. */
function conGerente(_sinUso: Record<string, never>, estructura?: Record<string, unknown>): Nucleo {
  const base = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
  const g = base.mundo.personas[GERENTE]!;
  const mundo = { ...base.mundo, personas: { ...base.mundo.personas, [GERENTE]: g } };
  return { ...base, mundo: estructura ? conMemoria(mundo, { personaId: GERENTE, datos: [criterio(estructura)] }) : mundo };
}

/** Un pedido abierto, para no depender del sorteo, con su revisión del gerente a la hora de `enMs`. */
function conPedidoRevisado(n: Nucleo, p: Partial<Pedido>, enMs: number): Nucleo {
  const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: enMs + 40 * HORA, estado: 'abierto', ...p };
  const con = { ...n, mundo: { ...n.mundo, pedidos: { ...pedidosDe(n.mundo), [pedido.id]: pedido } } };
  return agendar(con, [{ en: enMs, tipo: REVISION_DE_PEDIDO, datos: { pedidoId: pedido.id } }]);
}

/** Corre hasta que el gerente "se despierta" por el pedido: queda esperando su decisión, que llega de afuera. */
const despertado = (n: Nucleo, p: Partial<Pedido> = {}): Nucleo => avanzarMundo(conPedidoRevisado(n, p, T0 + HORA), T0 + 2 * HORA).nucleo;

describe('el gerente de operaciones y los pedidos', () => {
  it('con nave y piloto libres el motor no decide ni asigna a nadie: deja el pedido abierto, sin avisos ni viaje', () => {
    const n = conPedidoRevisado(conGerente({}, { autonomia: 'decide-solo' }), {}, T0 + HORA);
    const r = avanzarMundo(n, T0 + 2 * HORA);
    const p = pedidosDe(r.nucleo.mundo)['ped-x']!;
    expect(p.estado).toBe('abierto');
    expect(r.salidas.some((s) => s.tipo === 'resolvio-un-miembro' || s.tipo === 'consulta-de-miembro')).toBe(false);
    // Quien lo atienda lo deciden los miembros: el motor solo exige que sea de la empresa.
    expect(puedeActuarEn(r.nucleo.mundo, GERENTE, 'e-jugador')).toBe(true);
    expect(puedeActuarEn(r.nucleo.mundo, GERENTE, 'e-selene')).toBe(false);
    // Si la decisión no llega, se vuelve a mirar más tarde (el recordatorio vuelve a poner el pedido en la bandeja).
    expect(r.nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO && (e.datos as { pedidoId: string }).pedidoId === 'ped-x')).toBe(true);
  });

  it('si decide aceptar, el motor lo cumple con la nave y el piloto libres y lo anota como suyo', () => {
    const n = despertado(conGerente({}));
    const r = aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 2 * HORA);
    expect(r.aplicada).toBe(true);
    const p = pedidosDe(r.nucleo.mundo)['ped-x']!;
    expect(p.estado).toBe('en-curso');
    expect(p.decididoPor).toBe(GERENTE);
    expect(r.nucleo.mundo.activos[p.activoId!]!.estado).toBe('en-viaje');
    expect(r.salidas[0]!.datos).toMatchObject({ personaId: GERENTE, que: 'acepto-pedido', prioridad: 'informativo' });
  });

  it('si decide consultar, el pedido sigue abierto, queda marcado con quién consultó y sale la consulta con sus palabras', () => {
    const n = despertado(conGerente({}));
    const r = aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'consultar', texto: 'Es grande, ¿lo tomo?' }, T0 + 2 * HORA);
    expect(r.aplicada).toBe(true);
    const p = pedidosDe(r.nucleo.mundo)['ped-x']!;
    expect(p.estado).toBe('abierto');
    expect(p.consultadoA).toBe(GERENTE);
    expect(r.salidas[0]!.datos).toMatchObject({ personaId: GERENTE, motivo: 'pedido', pedidoId: 'ped-x', prioridad: 'decision', texto: 'Es grande, ¿lo tomo?' });
  });

  it('el motor dispone: rechaza una decisión de quien no esperaba el pedido o de un pedido que ya no está abierto', () => {
    const n = despertado(conGerente({}));
    expect(aplicarDecisionDelGerente(n, 'ped-x', 'p-otro', { decision: 'aceptar' }, T0 + 2 * HORA).aplicada).toBe(false);
    expect(aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 41 * HORA).aplicada).toBe(false); // venció
    const aceptado = aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 2 * HORA).nucleo;
    expect(aplicarDecisionDelGerente(aceptado, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 2 * HORA).aplicada).toBe(false); // ya está en curso
  });

  it('si ya no hay con qué cumplirlo al decidir, no cambia el viaje y se vuelve a mirar más tarde', () => {
    const n = despertado(conGerente({}));
    const nave = Object.values(n.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(n.mundo.personas).find((p) => p.puesto === 'Piloto')!.id;
    const ocupada = aceptarPedido(conPedidoRevisado({ ...n, agenda: [] }, { id: 'ped-a', venceMs: T0 + 30 * HORA }, T0 + 30 * HORA), 'e-jugador', 'ped-a', nave, piloto, T0 + 2 * HORA).nucleo;
    const r = aplicarDecisionDelGerente(ocupada, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 2 * HORA);
    expect(r.aplicada).toBe(false);
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.estado).toBe('abierto');
  });

  it('si no hay nave libre lo deja abierto, sin esperar a nadie, y vuelve a mirarlo más tarde', () => {
    const base = conGerente({});
    const nave = Object.values(base.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(base.mundo.personas).find((p) => p.puesto === 'Piloto')!.id;
    const ocupada = aceptarPedido(conPedidoRevisado(base, { id: 'ped-a' }, T0 + 30 * HORA), 'e-jugador', 'ped-a', nave, piloto, T0 + HORA).nucleo;
    const n = conPedidoRevisado(ocupada, { id: 'ped-b', venceMs: T0 + 40 * HORA }, T0 + 2 * HORA);
    const r = avanzarMundo(n, T0 + 3 * HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-b']!.estado).toBe('abierto');
    expect(r.nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO && (e.datos as { pedidoId: string }).pedidoId === 'ped-b' && e.en > T0 + 3 * HORA)).toBe(true);
  });

  it('un pedido que se genera trae su recordatorio agendado, haya o no gerente', () => {
    const r = avanzarMundo(conGerente({}), T0 + 3 * HORA);
    const hay = pedidosDe(r.nucleo.mundo);
    expect(Object.keys(hay).length).toBeGreaterThan(0);
    expect(r.nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO)).toBe(true);
  });
});

describe('el gerente de operaciones y las naves en la Luna', () => {
  const conCriterio = (n: Nucleo, estructura?: Record<string, unknown>): Nucleo => ({ ...n, mundo: conMemoria(n.mundo, { personaId: GERENTE, datos: estructura ? [criterio(estructura)] : [] }) });
  /**
   * El dueño manda el primer pedido de ida (mientras tanto el gerente solo consulta, para que no se le adelante);
   * devuelve el mundo apenas la nave entrega en la Luna, con el criterio que se quiera ver en acción.
   */
  function conNaveEnLaLuna(n: Nucleo, estructura?: Record<string, unknown>): { nucleo: Nucleo; llegadaMs: number; nave: string } {
    let t = n.avanzadoHasta;
    let actual = conCriterio(n, { autonomia: 'consulta-siempre' });
    for (let i = 0; i < 40; i++) {
      t += 6 * HORA;
      actual = avanzarMundo(actual, t).nucleo;
      const p = Object.values(pedidosDe(actual.mundo)).find((x) => x.estado === 'abierto' && origenDe(x) === 'tierra');
      if (!p) continue;
      const nave = Object.values(actual.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
      const piloto = Object.values(actual.mundo.personas).find((x) => x.puesto === 'Piloto')!.id;
      const a = aceptarPedido(actual, 'e-jugador', p.id, nave, piloto, t);
      return { nucleo: conCriterio(avanzarMundo(a.nucleo, a.llegadaMs + 1).nucleo, estructura), llegadaMs: a.llegadaMs, nave };
    }
    throw new Error('no llegó ningún pedido de ida');
  }
  /** La nave terminó de descargar en la Luna y el gerente fue despertado a decidir qué hacer con ella. */
  const conGerenteDespertado = () => {
    const x = conNaveEnLaLuna(conGerente({}));
    return { ...x, nucleo: avanzarMundo(x.nucleo, x.llegadaMs + DESCARGA_MS + HORA).nucleo };
  };

  it('al terminar de descargar el motor no decide: la nave queda esperando que alguien decida y se lo recuerda cada tanto', () => {
    const { nucleo, nave } = conGerenteDespertado();
    expect(nucleo.mundo.activos[nave]!.estado).toBe('en-luna');
    expect(navesEsperandoDecision(nucleo, 'e-jugador')).toEqual([expect.objectContaining({ activoId: nave })]);
    expect(nucleo.agenda.some((e) => e.tipo === 'decision-de-nave')).toBe(true);
  });

  it('si decide volver, la nave vuelve vacía a la Tierra y avisa; si decide esperar, sigue en la Luna', () => {
    const { nucleo, nave } = conGerenteDespertado();
    const ahora = nucleo.avanzadoHasta;
    const espera = aplicarDecisionDeNave(nucleo, nave, GERENTE, { decision: 'esperar' }, ahora);
    expect(espera.aplicada).toBe(true);
    expect(espera.nucleo.mundo.activos[nave]!.estado).toBe('en-luna');
    const vuelve = aplicarDecisionDeNave(nucleo, nave, GERENTE, { decision: 'volver' }, ahora);
    expect(vuelve.salidas[0]!.datos).toMatchObject({ personaId: GERENTE, que: 'mando-de-vuelta-la-nave', activoId: nave });
    const fin = avanzarMundo(vuelve.nucleo, ahora + 100 * HORA);
    expect(fin.nucleo.mundo.activos[nave]!.estado).toBe('en-tierra');
    expect(fin.salidas.some((s) => s.tipo === 'nave-de-regreso')).toBe(true);
  });

  it('si consulta, le pregunta al dueño con sus palabras y la nave sigue esperando', () => {
    const { nucleo, nave } = conGerenteDespertado();
    const r = aplicarDecisionDeNave(nucleo, nave, GERENTE, { decision: 'consultar', texto: '¿Espero carga o la mando vacía?' }, nucleo.avanzadoHasta);
    expect(r.salidas[0]!.datos).toMatchObject({ motivo: 'nave', activoId: nave, prioridad: 'decision', texto: '¿Espero carga o la mando vacía?' });
    expect(r.nucleo.mundo.activos[nave]!.estado).toBe('en-luna');
  });

  it('el motor dispone: rechaza la decisión de otro miembro o de una nave que ya no espera', () => {
    const { nucleo, nave } = conGerenteDespertado();
    expect(aplicarDecisionDeNave(nucleo, nave, 'p-otro', { decision: 'volver' }, nucleo.avanzadoHasta).aplicada).toBe(false);
    const ya = aplicarDecisionDeNave(nucleo, nave, GERENTE, { decision: 'volver' }, nucleo.avanzadoHasta).nucleo; // ya se decidió: otro miembro llega tarde
    expect(aplicarDecisionDeNave(ya, nave, GERENTE, { decision: 'volver' }, ya.avanzadoHasta).aplicada).toBe(false);
  });

  it('si el gerente acepta una carga de vuelta mientras la nave descarga, la nave sale con ella y no vuelve vacía', () => {
    const { nucleo, llegadaMs, nave } = conNaveEnLaLuna(conGerente({ ambicion: 1, cautela: 0 }));
    const vuelta: Pedido = { id: 'ped-vuelta', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Ilmenita refinada', kg: 400, origen: 'luna', destino: 'tierra', pago: 42_000, venceMs: llegadaMs + 60 * HORA, estado: 'abierto' };
    const con = agendar({ ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [vuelta.id]: vuelta } } }, [{ en: llegadaMs + HORA / 2, tipo: REVISION_DE_PEDIDO, datos: { pedidoId: vuelta.id } }]);
    const r = avanzarMundo(con, llegadaMs + HORA);
    const d = aplicarDecisionDelGerente(r.nucleo, 'ped-vuelta', GERENTE, { decision: 'aceptar' }, llegadaMs + HORA);
    expect(d.aplicada).toBe(true);
    expect(pedidosDe(d.nucleo.mundo)['ped-vuelta']!.estado).toBe('en-curso');
    expect(d.nucleo.mundo.activos[nave]!.estado).toBe('en-viaje');
    const fin = avanzarMundo(d.nucleo, llegadaMs + HORA + 90 * HORA);
    expect(pedidosDe(fin.nucleo.mundo)['ped-vuelta']!.estado).toBe('entregado');
    expect(fin.salidas.some((x) => x.tipo === 'nave-de-regreso')).toBe(false); // nunca volvió vacía
  });
});

describe('lo que le pasa al gerente queda en su historial', () => {
  const historial = (n: Nucleo) => historialDe(n.mundo, GERENTE);

  it('un pedido que aceptó él y se entrega es un acierto suyo con ese cliente (la confianza no la mueve el motor)', () => {
    const n = despertado(conGerente({}));
    const aceptado = aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'aceptar' }, T0 + 2 * HORA).nucleo;
    expect(pedidosDe(aceptado.mundo)['ped-x']!.decididoPor).toBe(GERENTE);
    expect(contadorDe(historial(aceptado), 'acierto', 'pedidos')).toBe(0); // todavía no llegó
    const llegada = pedidosDe(aceptado.mundo)['ped-x']!.llegadaMs!;
    const fin = avanzarMundo(aceptado, llegada + HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('entregado');
    expect(contadorDe(historial(fin), 'acierto', 'pedidos', 'e-selene')).toBe(1);
  });

  it('un pedido que aceptó el dueño no le suma nada al gerente', () => {
    const n = conGerente({}, { autonomia: 'consulta-siempre' });
    const pedido: Pedido = { id: 'ped-d', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 40 * HORA, estado: 'abierto' };
    const con = { ...n, mundo: { ...n.mundo, pedidos: { ...pedidosDe(n.mundo), [pedido.id]: pedido } } };
    const naveLibre = Object.values(con.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(con.mundo.personas).find((x) => x.empresaId === 'e-jugador' && x.puesto === 'Piloto')!.id;
    const { nucleo } = aceptarPedido(con, 'e-jugador', 'ped-d', naveLibre, piloto, T0 + HORA);
    expect(pedidosDe(nucleo.mundo)['ped-d']!.decididoPor).toBeUndefined();
    const fin = avanzarMundo(nucleo, pedidosDe(nucleo.mundo)['ped-d']!.llegadaMs! + HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-d']!.estado).toBe('entregado');
    expect(contadorDe(historial(fin), 'acierto', 'pedidos')).toBe(0);
  });

  it('un pedido que vence abierto se anota como dudoso y no mueve la confianza', () => {
    const consultado = aplicarDecisionDelGerente(despertado(conGerente({}), { venceMs: T0 + 5 * HORA }), 'ped-x', GERENTE, { decision: 'consultar' }, T0 + 2 * HORA).nucleo;
    const n = agendar(consultado, [{ en: T0 + 5 * HORA, tipo: PEDIDO_VENCE, datos: { pedidoId: 'ped-x' } }]);
    const fin = avanzarMundo(n, T0 + 6 * HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('vencido');
    expect(contadorDe(historial(fin), 'dudoso', 'pedidos', 'e-selene')).toBe(1);
  });

  it('un pedido que vence sin que nadie haya decidido nada (sin nave libre) no es un hecho de nadie', () => {
    const n = agendar(conGerente({}, { autonomia: 'consulta-siempre' }), [{ en: T0 + 5 * HORA, tipo: PEDIDO_VENCE, datos: { pedidoId: 'ped-x' } }]);
    const sinRevisar = { ...n, mundo: { ...n.mundo, pedidos: { ...pedidosDe(n.mundo), 'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 5 * HORA, estado: 'abierto' as const } } } };
    const fin = avanzarMundo(sinRevisar, T0 + 6 * HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('vencido');
    expect(contadorDe(historial(fin), 'dudoso', 'pedidos', 'e-selene')).toBe(0);
  });

  it('el pedido consultado queda marcado con quién consultó', () => {
    const n = despertado(conGerente({}));
    const r = aplicarDecisionDelGerente(n, 'ped-x', GERENTE, { decision: 'consultar' }, T0 + 2 * HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.consultadoA).toBe(GERENTE);
  });
});

describe('el parte del gerente', () => {
  const conHoraDelParte = (n: Nucleo = conGerente({})): Nucleo => avanzarMundo(n, T0 + 25 * HORA).nucleo;

  it('por defecto se agenda uno por día; a la hora el motor no escribe nada: deja al gerente pendiente de despertar', () => {
    const n = conGerente({});
    expect(n.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(true);
    const r = avanzarMundo(n, T0 + 25 * HORA);
    expect(r.salidas.some((s) => s.tipo === 'parte-de-miembro')).toBe(false);
    expect(despertadoresPendientes(r.nucleo)).toEqual([expect.objectContaining({ personaId: GERENTE, empresaId: 'e-jugador', desdeMs: T0 })]);
    // Mientras no lo escriba no se agenda otro parte.
    expect(r.nucleo.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(false);
    expect(avanzarMundo(r.nucleo, T0 + 80 * HORA).nucleo.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(false);
  });

  it('el despertador propio lo atiende el motor para cualquier miembro de la empresa, no solo para el gerente (con su nota)', () => {
    const n = conGerente({});
    const { nucleo } = agendarDespertadorPropio(n, 'p-piloto', 'e-jugador', T0 + 3 * HORA, T0, T0, 'Avisarle al jefe cuando salga la nave');
    const r = avanzarMundo(nucleo, T0 + 4 * HORA);
    expect(despertadoresPendientes(r.nucleo)).toEqual(expect.arrayContaining([expect.objectContaining({ personaId: 'p-piloto', nota: 'Avisarle al jefe cuando salga la nave' })]));
  });

  it('cuando lo escribe, sale como novedad informativa con sus palabras y se agenda el parte para cuando él pidió', () => {
    const n = conHoraDelParte();
    const ahora = T0 + 26 * HORA;
    const r = aplicarParteDelMiembro(n, GERENTE, { texto: 'Todo tranquilo, jefe.', proximoEnMs: ahora + 12 * HORA }, ahora);
    expect(r.aplicada).toBe(true);
    expect(r.salidas[0]!.datos).toMatchObject({ personaId: GERENTE, texto: 'Todo tranquilo, jefe.', prioridad: 'informativo', desdeMs: T0 });
    expect(despertadoresPendientes(r.nucleo)).toEqual([]);
    expect(r.nucleo.agenda.find((e) => e.tipo === PARTE_DEL_MIEMBRO)!.en).toBe(ahora + 12 * HORA);
  });

  it('si no pide fecha, el de partida vuelve a agendarse solo, un día después', () => {
    const n = conHoraDelParte();
    const ahora = T0 + 26 * HORA;
    const r = aplicarParteDelMiembro(n, GERENTE, { texto: 'Sin novedades.' }, ahora);
    expect(r.nucleo.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(false);
    const siguiente = avanzarMundo(r.nucleo, ahora + HORA).nucleo; // asegurarAgenda
    expect(siguiente.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(true);
  });

  it('el motor dispone: no se aplica un parte que no estaba pendiente ni uno vacío', () => {
    const n = conGerente({});
    expect(aplicarParteDelMiembro(n, GERENTE, { texto: 'x' }, T0 + HORA).aplicada).toBe(false);
    const pendiente = conHoraDelParte(n);
    expect(aplicarParteDelMiembro(pendiente, GERENTE, {}, T0 + 26 * HORA).aplicada).toBe(false);
    expect(aplicarParteDelMiembro(pendiente, 'p-otro', { texto: 'x' }, T0 + 26 * HORA).aplicada).toBe(false);
  });

  it('los hechos del período cuentan lo entregado, lo cobrado y lo pendiente', () => {
    const base = conGerente({});
    const entregado: Pedido = { id: 'ped-e', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'x', kg: 1, origen: 'tierra', destino: 'luna', pago: 40_000, venceMs: T0, estado: 'entregado', llegadaMs: T0 + 10 * HORA };
    const enCurso: Pedido = { id: 'ped-v', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Paneles', kg: 1, origen: 'tierra', destino: 'luna', pago: 40_000, venceMs: T0 + 1000 * HORA, estado: 'en-curso' };
    const n = { ...base, mundo: { ...base.mundo, pedidos: { ...pedidosDe(base.mundo), [entregado.id]: entregado, [enCurso.id]: enCurso } } };
    const t = hechosParaElParte(n, 'e-jugador', T0, T0 + 25 * HORA);
    expect(t).toContain('1 pedidos entregados y 40000 créditos cobrados');
    expect(t).toContain('1 pedidos en viaje (Paneles de Selene)');
  });
});

describe('un miembro le dice algo a su jefe por iniciativa propia', () => {
  it('un comentario sale como parte informativo y una pregunta como consulta que pide decisión', () => {
    const n = conGerente({});
    const c = aplicarMensajeDeMiembro(n, GERENTE, { texto: ' Llegó un pedido grande. ', esPregunta: false }, T0);
    expect(c.aplicada).toBe(true);
    expect(c.salidas[0]).toMatchObject({ tipo: 'parte-de-miembro', datos: { empresaId: 'e-jugador', personaId: GERENTE, texto: 'Llegó un pedido grande.', prioridad: 'informativo' } });
    const q = aplicarMensajeDeMiembro(n, GERENTE, { texto: '¿Lo tomo?', esPregunta: true }, T0);
    expect(q.salidas[0]).toMatchObject({ tipo: 'consulta-de-miembro', datos: { empresaId: 'e-jugador', personaId: GERENTE, texto: '¿Lo tomo?', prioridad: 'decision' } });
    expect(q.nucleo).toBe(n); // no toca el mundo: solo habla
  });

  it('sin texto o de alguien que no existe, no pasa nada', () => {
    const n = conGerente({});
    expect(aplicarMensajeDeMiembro(n, GERENTE, { texto: '   ', esPregunta: false }, T0).aplicada).toBe(false);
    expect(aplicarMensajeDeMiembro(n, 'p-nadie', { texto: 'hola', esPregunta: false }, T0).aplicada).toBe(false);
  });
});

describe('nadie decide por la nave: el plazo y los recordatorios', () => {
  it('esperar renueva el plazo; si nadie decide en 72 horas, la nave vuelve vacía', () => {
    const base = conGerente({});
    const nave = Object.values(base.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const enLuna: Nucleo = { ...base, mundo: { ...base.mundo, activos: { ...base.mundo.activos, [nave]: { ...base.mundo.activos[nave]!, estado: 'en-luna' } } } };
    const con = agendar(enLuna, [{ en: T0 + HORA, tipo: 'decision-de-nave', datos: { activoId: nave, desdeMs: T0 } }]);
    // Pasado el plazo sin decisión, vuelve.
    const sola = avanzarMundo(con, T0 + 100 * HORA);
    expect(sola.salidas.some((s) => s.tipo === 'nave-de-regreso')).toBe(true);
    // Si alguien decide esperar a las 60 horas, el plazo se cuenta desde ahí: a las 100 horas sigue esperando.
    const a60 = avanzarMundo(con, T0 + 60 * HORA).nucleo;
    const espera = aplicarDecisionDeNave(a60, nave, GERENTE, { decision: 'esperar' }, T0 + 60 * HORA);
    expect(espera.aplicada).toBe(true);
    const a100 = avanzarMundo(espera.nucleo, T0 + 100 * HORA);
    expect(a100.salidas.some((s) => s.tipo === 'nave-de-regreso')).toBe(false);
    expect(a100.nucleo.mundo.activos[nave]!.estado).toBe('en-luna');
  });

  it('un candidato o alguien de otra empresa no puede decidir por la nave', () => {
    const base = conGerente({});
    const nave = Object.values(base.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const enLuna: Nucleo = { ...base, mundo: { ...base.mundo, activos: { ...base.mundo.activos, [nave]: { ...base.mundo.activos[nave]!, estado: 'en-luna' } } } };
    const ajeno = Object.values(base.mundo.personas).find((p) => p.empresaId !== 'e-jugador')!;
    expect(aplicarDecisionDeNave(enLuna, nave, ajeno.id, { decision: 'volver' }, T0).aplicada).toBe(false);
  });
});
