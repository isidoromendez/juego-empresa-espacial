import { EQUIPO_DE_PRUEBA, crearPartida } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { anexoDeNovedad, textoDeNovedad } from './novedades.js';

const T0 = Date.parse('2026-12-17T12:00:00Z');
const n = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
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

  it('el parte es el texto que escribió el miembro, y sin texto no hay novedad', () => {
    expect(textoDeNovedad('parte-de-miembro', { texto: 'Entregamos dos pedidos y cobramos 80.000.' }, conPedido)).toBe('Entregamos dos pedidos y cobramos 80.000.');
    expect(textoDeNovedad('parte-de-miembro', { entregados: 2 }, conPedido)).toBeNull();
  });

  it('se guarda en los partes de la empresa con la prioridad que propuso el miembro', () => {
    const a = anexoDeNovedad({ tipo: 'consulta-de-miembro', datos: { empresaId: 'e-jugador', personaId: 'p-orbital', nombre: 'Tomás Aguirre', motivo: 'pedido', pedidoId: 'ped-1', prioridad: 'urgente' } }, T0, 3, conPedido)!;
    expect(a.ruta).toBe(`empresas/e-jugador/partes/${T0}-003`);
    expect(a.datos).toMatchObject({ prioridad: 'urgente', nombre: 'Tomás Aguirre', enMs: T0 });
  });

  it('un parte lleva la hora en que se escribió, no cuando se procesó', () => {
    const a = anexoDeNovedad({ tipo: 'parte-de-miembro', datos: { empresaId: 'e-jugador', nombre: 'Tomás Aguirre', hastaMs: T0 - 3_600_000, texto: 'Sin novedades.' } }, T0, 0, conPedido)!;
    expect(a.datos['enMs']).toBe(T0 - 3_600_000);
  });

  it('lo que no es una novedad del equipo, o no tiene empresa, no se guarda', () => {
    expect(anexoDeNovedad({ tipo: 'movimientos', datos: { empresaId: 'e-jugador' } }, T0, 0, conPedido)).toBeNull();
    expect(anexoDeNovedad({ tipo: 'parte-de-miembro', datos: {} }, T0, 0, conPedido)).toBeNull();
  });
});
