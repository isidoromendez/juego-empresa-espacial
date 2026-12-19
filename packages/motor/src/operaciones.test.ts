import { describe, expect, it } from 'vitest';
import { agendar } from './agenda.js';
import { conMemoria, type DatoDeMemoria } from '@light-delay/personas';
import { avanzarMundo } from './mundo.js';
import type { Nucleo, Pedido } from './nucleo.js';
import { crearPartida } from './partida.js';
import { aceptarPedido, DESCARGA_MS, origenDe, PEDIDO_VENCE, pedidosDe, REVISION_DE_PEDIDO } from './pedidos.js';
import { PARTE_DEL_MIEMBRO } from './operaciones.js';
import { contadorDe, historialDe } from '@light-delay/personas';
import { datoDePostura } from '@light-delay/personas';

const HORA = 3_600_000;
const T0 = Date.parse('2026-12-12T00:00:00Z');
const GERENTE = 'p-orbital';

const criterio = (estructura: Record<string, unknown>): DatoDeMemoria => ({ id: 'c', clase: 'criterio', texto: 'lo que dijo el dueño', estructura, origen: 'dueno-en-chat', desdeMs: T0 });

/** La empresa con su gerente de operaciones, con los rasgos y el criterio que se le den. */
function conGerente(rasgos: Partial<Nucleo['mundo']['personas'][string]['rasgos']>, estructura?: Record<string, unknown>): Nucleo {
  const base = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
  const g = base.mundo.personas[GERENTE]!;
  const mundo = { ...base.mundo, personas: { ...base.mundo.personas, [GERENTE]: { ...g, rasgos: { ...g.rasgos, ...rasgos } } } };
  return { ...base, mundo: estructura ? conMemoria(mundo, { personaId: GERENTE, datos: [criterio(estructura)] }) : mundo };
}

/** Un pedido abierto, para no depender del sorteo, con su revisión del gerente a la hora de `enMs`. */
function conPedidoRevisado(n: Nucleo, p: Partial<Pedido>, enMs: number): Nucleo {
  const pedido: Pedido = { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: enMs + 40 * HORA, estado: 'abierto', ...p };
  const con = { ...n, mundo: { ...n.mundo, pedidos: { ...pedidosDe(n.mundo), [pedido.id]: pedido } } };
  return agendar(con, [{ en: enMs, tipo: REVISION_DE_PEDIDO, datos: { pedidoId: pedido.id } }]);
}

describe('el gerente de operaciones y los pedidos', () => {
  it('si el dueño le dijo que decida solo, acepta el pedido con la nave y el piloto libres', () => {
    const n = conPedidoRevisado(conGerente({}, { autonomia: 'decide-solo' }), {}, T0 + HORA);
    const r = avanzarMundo(n, T0 + 2 * HORA);
    const p = pedidosDe(r.nucleo.mundo)['ped-x']!;
    expect(p.estado).toBe('en-curso');
    expect(p.activoId).toBeDefined();
    expect(r.nucleo.mundo.activos[p.activoId!]!.estado).toBe('en-viaje');
    const aviso = r.salidas.find((s) => s.tipo === 'resolvio-un-miembro')!;
    expect(aviso.datos).toMatchObject({ personaId: GERENTE, que: 'acepto-pedido', prioridad: 'informativo' });
  });

  it('si le dijo que consulte siempre, no acepta: le pregunta al dueño y el pedido sigue abierto', () => {
    const n = conPedidoRevisado(conGerente({}, { autonomia: 'consulta-siempre' }), {}, T0 + HORA);
    const r = avanzarMundo(n, T0 + 2 * HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.estado).toBe('abierto');
    expect(r.salidas.find((s) => s.tipo === 'consulta-de-miembro')!.datos).toMatchObject({ personaId: GERENTE, motivo: 'pedido', pedidoId: 'ped-x', prioridad: 'decision' });
  });

  it('sin instrucciones, decide su personalidad: el audaz acepta un pedido grande, el prudente lo consulta', () => {
    const grande = { pago: 58_000, kg: 900 };
    const audaz = avanzarMundo(conPedidoRevisado(conGerente({ ambicion: 0.95, cautela: 0.05 }), grande, T0 + HORA), T0 + 2 * HORA);
    const prudente = avanzarMundo(conPedidoRevisado(conGerente({ ambicion: 0.05, cautela: 0.95 }), grande, T0 + HORA), T0 + 2 * HORA);
    expect(pedidosDe(audaz.nucleo.mundo)['ped-x']!.estado).toBe('en-curso');
    expect(pedidosDe(prudente.nucleo.mundo)['ped-x']!.estado).toBe('abierto');
    expect(prudente.salidas.some((s) => s.tipo === 'consulta-de-miembro')).toBe(true);
  });

  it('si no hay nave libre lo deja abierto y vuelve a mirarlo más tarde', () => {
    const base = conGerente({}, { autonomia: 'decide-solo' });
    const nave = Object.values(base.mundo.activos).find((a) => a.empresaId === 'e-jugador')!.id;
    const piloto = Object.values(base.mundo.personas).find((p) => p.puesto === 'Piloto')!.id;
    const ocupada = aceptarPedido(conPedidoRevisado(base, { id: 'ped-a' }, T0 + 30 * HORA), 'e-jugador', 'ped-a', nave, piloto, T0 + HORA).nucleo;
    const n = conPedidoRevisado(ocupada, { id: 'ped-b', venceMs: T0 + 40 * HORA }, T0 + 2 * HORA);
    const r = avanzarMundo(n, T0 + 3 * HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-b']!.estado).toBe('abierto');
    expect(r.nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO && (e.datos as { pedidoId: string }).pedidoId === 'ped-b' && e.en > T0 + 3 * HORA)).toBe(true);
  });

  it('un pedido que se genera con gerente en la empresa trae su revisión agendada', () => {
    const r = avanzarMundo(conGerente({}), T0 + 3 * HORA);
    const hay = pedidosDe(r.nucleo.mundo);
    expect(Object.keys(hay).length).toBeGreaterThan(0);
    const revisado = r.salidas.some((s) => s.tipo === 'resolvio-un-miembro' || s.tipo === 'consulta-de-miembro') || r.nucleo.agenda.some((e) => e.tipo === REVISION_DE_PEDIDO);
    expect(revisado).toBe(true);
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
  /** Cuándo la nave vuelve a la Tierra, mirando hora por hora. */
  function cuandoVuelve(nucleo: Nucleo, nave: string): { vueltaMs: number; salidas: readonly { tipo: string; datos?: unknown }[] } {
    const salidas: { tipo: string; datos?: unknown }[] = [];
    let actual = nucleo;
    for (let h = 1; h < 24 * 20; h++) {
      const r = avanzarMundo(actual, actual.avanzadoHasta + HORA);
      salidas.push(...r.salidas);
      actual = r.nucleo;
      if (actual.mundo.activos[nave]!.estado === 'en-tierra') return { vueltaMs: actual.avanzadoHasta, salidas };
    }
    throw new Error('la nave no volvió');
  }
  /** Que el gerente nunca acepte pedidos solo: así la nave no recibe cargas y se ve cuándo decide volver. */
  const siempreConsulta = { autonomia: 'consulta-siempre' } as const;

  it('el paciente espera mucho más una carga que el impaciente antes de mandarla vacía', () => {
    const paciente = conNaveEnLaLuna(conGerente({ ambicion: 1, cautela: 0 }), siempreConsulta);
    const impaciente = conNaveEnLaLuna(conGerente({ ambicion: 0, cautela: 1 }), siempreConsulta);
    const vp = cuandoVuelve(paciente.nucleo, paciente.nave).vueltaMs - paciente.llegadaMs;
    const vi = cuandoVuelve(impaciente.nucleo, impaciente.nave).vueltaMs - impaciente.llegadaMs;
    expect(vp - vi).toBeGreaterThanOrEqual(54 * HORA); // la paciencia va de 6 a 72 horas
    expect(vi).not.toBe(DESCARGA_MS + 72 * HORA); // ya no vuelve a las 84 horas fijas
  });

  it('el que se anima poco le pregunta al dueño qué hacer con la nave, una sola vez', () => {
    const { nucleo, nave } = conNaveEnLaLuna(conGerente({ ambicion: 0.2, cautela: 0.9 }));
    const { salidas } = cuandoVuelve(nucleo, nave);
    const consultas = salidas.filter((s) => s.tipo === 'consulta-de-miembro' && (s.datos as { motivo?: string }).motivo === 'nave');
    expect(consultas).toHaveLength(1);
    // Y la nave vuelve: sea con una carga que él aceptó o vacía por decisión suya.
    expect(salidas.some((s) => s.tipo === 'resolvio-un-miembro')).toBe(true);
  });

  it('el que decide solo no pregunta: toma una carga de vuelta mientras la nave descarga y no la manda vacía', () => {
    const { nucleo, llegadaMs, nave } = conNaveEnLaLuna(conGerente({ ambicion: 1, cautela: 0 }), { autonomia: 'decide-solo' });
    const vuelta: Pedido = { id: 'ped-vuelta', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Ilmenita refinada', kg: 400, origen: 'luna', destino: 'tierra', pago: 42_000, venceMs: llegadaMs + 60 * HORA, estado: 'abierto' };
    const con = agendar({ ...nucleo, mundo: { ...nucleo.mundo, pedidos: { ...pedidosDe(nucleo.mundo), [vuelta.id]: vuelta } } }, [{ en: llegadaMs + HORA / 2, tipo: REVISION_DE_PEDIDO, datos: { pedidoId: vuelta.id } }]);
    const r = avanzarMundo(con, llegadaMs + HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-vuelta']!.estado).toBe('en-curso');
    expect(r.nucleo.mundo.activos[nave]!.estado).toBe('en-viaje');
    expect(r.salidas.some((s) => s.tipo === 'consulta-de-miembro')).toBe(false);
    const fin = avanzarMundo(r.nucleo, llegadaMs + HORA + 90 * HORA);
    expect(pedidosDe(fin.nucleo.mundo)['ped-vuelta']!.estado).toBe('entregado');
    expect(fin.salidas.some((x) => x.tipo === 'nave-de-regreso')).toBe(false); // nunca volvió vacía (y después puede haber salido con otra carga)
  });
});

describe('las posturas del gerente al decidir sobre pedidos', () => {
  const conPostura = (n: Nucleo, estructura: Record<string, string | number>, origen?: 'dueno-en-chat'): Nucleo => {
    const d = datoDePostura({ familia: 'pedidos', ...estructura }, 'lo que concluyó', T0);
    if (typeof d === 'string') throw new Error(d);
    return { ...n, mundo: conMemoria(n.mundo, { personaId: GERENTE, datos: [...(n.mundo.memorias?.[GERENTE]?.datos ?? []), origen ? { ...d, origen } : d] }) };
  };
  const audaz = { ambicion: 0.95, cautela: 0.05 };
  const resultado = (n: Nucleo) => avanzarMundo(conPedidoRevisado(n, { pago: 58_000, kg: 900 }, T0 + HORA), T0 + 2 * HORA);

  it('una postura con ese cliente lo hace consultar aunque su personalidad aceptaría', () => {
    expect(pedidosDe(resultado(conGerente(audaz)).nucleo.mundo)['ped-x']!.estado).toBe('en-curso');
    const r = resultado(conPostura(conGerente(audaz), { 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }));
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.estado).toBe('abierto');
    expect(r.salidas.find((s) => s.tipo === 'consulta-de-miembro')!.datos).toMatchObject({ prioridad: 'decision' });
  });

  it('la postura de otro cliente no cambia nada', () => {
    const r = resultado(conPostura(conGerente(audaz), { 'cuando.cliente': 'e-otro', 'hace.nivel': 'consultar' }));
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.estado).toBe('en-curso');
  });

  it('puede subir la prioridad del aviso cuando consulta', () => {
    const r = resultado(conPostura(conGerente(audaz, { autonomia: 'consulta-siempre' }), { 'cuando.cliente': 'e-selene', 'hace.prioridad': 'urgente' }));
    expect(r.salidas.find((s) => s.tipo === 'consulta-de-miembro')!.datos).toMatchObject({ prioridad: 'urgente' });
  });

  it('lo que dijo el dueño manda sobre lo que concluyó el miembro', () => {
    const r = resultado(conPostura(conGerente(audaz, { autonomia: 'decide-solo' }), { 'cuando.cliente': 'e-selene', 'hace.nivel': 'consultar' }));
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.estado).toBe('en-curso');
  });

  it('un umbral de monto de la postura se aplica, y uno que el dueño fijó lo reemplaza', () => {
    const consulta = resultado(conPostura(conGerente(audaz), { 'cuando.cliente': 'e-selene', 'hace.umbral': 30_000 }));
    expect(pedidosDe(consulta.nucleo.mundo)['ped-x']!.estado).toBe('abierto');
    const pisada = resultado(conPostura(conGerente(audaz, { pagoMaximoSinConsultar: 90_000 }), { 'cuando.cliente': 'e-selene', 'hace.umbral': 30_000 }));
    expect(pedidosDe(pisada.nucleo.mundo)['ped-x']!.estado).toBe('en-curso');
  });
});

describe('lo que le pasa al gerente queda en su historial', () => {
  const historial = (n: Nucleo) => historialDe(n.mundo, GERENTE);

  it('un pedido que aceptó él y se entrega es un acierto suyo con ese cliente, y su confianza sube', () => {
    const n = conPedidoRevisado(conGerente({}, { autonomia: 'decide-solo' }), {}, T0 + HORA);
    const antes = n.mundo.personas[GERENTE]!.relaciones['e-jugador']!.confianza;
    const aceptado = avanzarMundo(n, T0 + 2 * HORA).nucleo;
    expect(pedidosDe(aceptado.mundo)['ped-x']!.decididoPor).toBe(GERENTE);
    expect(contadorDe(historial(aceptado), 'acierto', 'pedidos')).toBe(0); // todavía no llegó
    const llegada = pedidosDe(aceptado.mundo)['ped-x']!.llegadaMs!;
    const fin = avanzarMundo(aceptado, llegada + HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('entregado');
    expect(contadorDe(historial(fin), 'acierto', 'pedidos', 'e-selene')).toBe(1);
    expect(fin.mundo.personas[GERENTE]!.relaciones['e-jugador']!.confianza).toBeGreaterThan(antes);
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
    const n = agendar(conPedidoRevisado(conGerente({}, { autonomia: 'consulta-siempre' }), { venceMs: T0 + 5 * HORA }, T0 + HORA), [{ en: T0 + 5 * HORA, tipo: PEDIDO_VENCE, datos: { pedidoId: 'ped-x' } }]);
    const antes = n.mundo.personas[GERENTE]!.relaciones['e-jugador']!.confianza;
    const fin = avanzarMundo(n, T0 + 6 * HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('vencido');
    expect(contadorDe(historial(fin), 'dudoso', 'pedidos', 'e-selene')).toBe(1);
    expect(fin.mundo.personas[GERENTE]!.relaciones['e-jugador']!.confianza).toBe(antes);
  });

  it('un pedido que vence sin que nadie haya decidido nada (sin nave libre) no es un hecho de nadie', () => {
    const n = agendar(conGerente({}, { autonomia: 'consulta-siempre' }), [{ en: T0 + 5 * HORA, tipo: PEDIDO_VENCE, datos: { pedidoId: 'ped-x' } }]);
    const sinRevisar = { ...n, mundo: { ...n.mundo, pedidos: { ...pedidosDe(n.mundo), 'ped-x': { id: 'ped-x', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Repuestos', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 5 * HORA, estado: 'abierto' as const } } } };
    const fin = avanzarMundo(sinRevisar, T0 + 6 * HORA).nucleo;
    expect(pedidosDe(fin.mundo)['ped-x']!.estado).toBe('vencido');
    expect(contadorDe(historial(fin), 'dudoso', 'pedidos', 'e-selene')).toBe(0);
  });

  it('el pedido consultado queda marcado con quién consultó', () => {
    const n = conPedidoRevisado(conGerente({}, { autonomia: 'consulta-siempre' }), {}, T0 + HORA);
    const r = avanzarMundo(n, T0 + 2 * HORA);
    expect(pedidosDe(r.nucleo.mundo)['ped-x']!.consultadoA).toBe(GERENTE);
  });
});

describe('el parte del gerente', () => {
  const partesDe = (n: Nucleo, hasta: number) => avanzarMundo(n, hasta).salidas.filter((s) => s.tipo === 'parte-de-miembro');

  it('por defecto manda uno por día, informativo y con lo que pasó', () => {
    const n = conGerente({}, { autonomia: 'decide-solo' });
    expect(n.agenda.some((e) => e.tipo === PARTE_DEL_MIEMBRO)).toBe(true);
    const partes = partesDe(n, T0 + 3.5 * 24 * HORA);
    expect(partes).toHaveLength(3);
    expect(partes[0]!.datos).toMatchObject({ personaId: GERENTE, prioridad: 'informativo', desdeMs: T0 });
    expect(partes.reduce((t, p) => t + (p.datos as { entregados: number }).entregados, 0)).toBeGreaterThanOrEqual(0);
  });

  it('el dueño lo puede moldear: cada 12 horas, o ninguno', () => {
    const costumbre = (estructura: Record<string, unknown>): Nucleo => {
      const n = conGerente({});
      const d: DatoDeMemoria = { id: 'k', clase: 'costumbre', texto: 'cómo me quiere informar', estructura, origen: 'dueno-en-chat', desdeMs: T0 };
      const mundo = conMemoria(n.mundo, { personaId: GERENTE, datos: [d] });
      return { ...n, mundo, agenda: n.agenda.filter((e) => e.tipo !== PARTE_DEL_MIEMBRO) };
    };
    expect(partesDe(costumbre({ parteCadaHoras: 12 }), T0 + 2.5 * 24 * HORA)).toHaveLength(5);
    expect(partesDe(costumbre({ parteCadaHoras: 0 }), T0 + 5 * 24 * HORA)).toHaveLength(0);
  });

  it('el largo que le pidió el dueño viaja en el parte: normal por defecto, y el detalle de lo que está en viaje solo en el completo', () => {
    const conLargo = (largoDelParte?: string): Nucleo => {
      const base = conGerente({}, { autonomia: 'consulta-siempre' });
      const enCurso: Pedido = { id: 'ped-v', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'Paneles', kg: 1, origen: 'tierra', destino: 'luna', pago: 40_000, venceMs: T0 + 1000 * HORA, estado: 'en-curso' };
      const mundo = { ...base.mundo, pedidos: { ...pedidosDe(base.mundo), [enCurso.id]: enCurso } };
      if (!largoDelParte) return { ...base, mundo };
      const d: DatoDeMemoria = { id: 'k', clase: 'costumbre', texto: 'largo', estructura: { largoDelParte }, origen: 'dueno-en-chat', desdeMs: T0 };
      return { ...base, mundo: conMemoria(mundo, { personaId: GERENTE, datos: [d] }) };
    };
    const primero = (n: Nucleo) => partesDe(n, T0 + 25 * HORA)[0]!.datos as Record<string, unknown>;
    expect(primero(conLargo())).toMatchObject({ largo: 'normal' });
    expect(primero(conLargo())).not.toHaveProperty('detalleEnCurso');
    expect(primero(conLargo('breve'))).toMatchObject({ largo: 'breve' });
    expect(primero(conLargo('completo'))).toMatchObject({ largo: 'completo', detalleEnCurso: ['Paneles de Selene'] });
  });

  it('cuenta lo entregado y lo cobrado en el período', () => {
    const base = conGerente({}, { autonomia: 'consulta-siempre' });
    const entregado: Pedido = { id: 'ped-e', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene', carga: 'x', kg: 1, origen: 'tierra', destino: 'luna', pago: 40_000, venceMs: T0, estado: 'entregado', llegadaMs: T0 + 10 * HORA };
    const n = { ...base, mundo: { ...base.mundo, pedidos: { ...pedidosDe(base.mundo), [entregado.id]: entregado } } };
    expect(partesDe(n, T0 + 25 * HORA)[0]!.datos).toMatchObject({ entregados: 1, cobrado: 40_000 });
  });
});
