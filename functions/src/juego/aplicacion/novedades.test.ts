import { crearPartida } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { anexoDeNovedad, textoDeNovedad } from './novedades.js';

const T0 = Date.parse('2026-12-17T12:00:00Z');
const n = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y' });
const conPedido = {
  ...n,
  mundo: { ...n.mundo, pedidos: { 'ped-1': { id: 'ped-1', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene Minerales', carga: 'Paneles solares', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 1, estado: 'en-curso' } as const } },
};

describe('las novedades del equipo', () => {
  it('cuenta lo que aceptó, con el cliente, la carga y lo que paga', () => {
    const t = textoDeNovedad('resolvio-un-miembro', { que: 'acepto-pedido', pedidoId: 'ped-1', activoId: 'a-nave' }, conPedido)!;
    expect(t).toContain('Paneles solares de Selene Minerales');
    expect(t).toContain('39');
    expect(t).toContain('LN-CG-0001');
  });

  it('una consulta pregunta qué hacer, por el pedido o por la nave', () => {
    expect(textoDeNovedad('consulta-de-miembro', { motivo: 'pedido', pedidoId: 'ped-1' }, conPedido)).toContain('¿Lo tomo?');
    expect(textoDeNovedad('consulta-de-miembro', { motivo: 'nave', activoId: 'a-nave' }, conPedido)).toContain('esperando en la Luna');
  });

  it('el parte breve es una línea y el completo suma el detalle de lo que está en viaje', () => {
    const d = { entregados: 2, cobrado: 80_000, enCurso: 1, abiertos: 0, esperandoEnLaLuna: 0 };
    expect(textoDeNovedad('parte-de-miembro', { ...d, largo: 'breve' }, conPedido)).toBe('2 entregas, 80.000 créditos cobrados.');
    expect(textoDeNovedad('parte-de-miembro', { ...d, entregados: 0, cobrado: 0, largo: 'breve' }, conPedido)).toBe('Sin entregas.');
    const normal = textoDeNovedad('parte-de-miembro', { ...d, largo: 'normal' }, conPedido)!;
    const completo = textoDeNovedad('parte-de-miembro', { ...d, largo: 'completo', detalleEnCurso: ['Paneles solares de Selene Minerales'] }, conPedido)!;
    expect(normal).not.toContain('En viaje');
    expect(completo).toContain('En viaje: Paneles solares de Selene Minerales.');
    expect(completo.startsWith(normal)).toBe(true);
  });

  it('el parte resume lo entregado y lo pendiente, y dice cuando no hay nada', () => {
    const con = textoDeNovedad('parte-de-miembro', { entregados: 2, cobrado: 80_000, enCurso: 1, abiertos: 0, esperandoEnLaLuna: 1 }, conPedido)!;
    expect(con).toContain('Entregamos 2 pedidos');
    expect(con).toContain('1 pedido en viaje');
    expect(con).toContain('1 nave esperando en la Luna');
    expect(textoDeNovedad('parte-de-miembro', { entregados: 0, cobrado: 0, enCurso: 0, abiertos: 0, esperandoEnLaLuna: 0 }, conPedido)).toBe('No hubo entregas. No queda nada pendiente.');
  });

  it('se guarda en los partes de la empresa con la prioridad que propuso el miembro', () => {
    const a = anexoDeNovedad({ tipo: 'consulta-de-miembro', datos: { empresaId: 'e-jugador', personaId: 'p-orbital', nombre: 'Tomás Aguirre', motivo: 'pedido', pedidoId: 'ped-1', prioridad: 'urgente' } }, T0, 3, conPedido)!;
    expect(a.ruta).toBe(`empresas/e-jugador/partes/${T0}-003`);
    expect(a.datos).toMatchObject({ prioridad: 'urgente', nombre: 'Tomás Aguirre', enMs: T0 });
  });

  it('un parte lleva la hora en que se escribió, no cuando se procesó', () => {
    const a = anexoDeNovedad({ tipo: 'parte-de-miembro', datos: { empresaId: 'e-jugador', nombre: 'Tomás Aguirre', hastaMs: T0 - 3_600_000, entregados: 0 } }, T0, 0, conPedido)!;
    expect(a.datos['enMs']).toBe(T0 - 3_600_000);
  });

  it('lo que no es una novedad del equipo, o no tiene empresa, no se guarda', () => {
    expect(anexoDeNovedad({ tipo: 'movimientos', datos: { empresaId: 'e-jugador' } }, T0, 0, conPedido)).toBeNull();
    expect(anexoDeNovedad({ tipo: 'parte-de-miembro', datos: {} }, T0, 0, conPedido)).toBeNull();
  });
});
