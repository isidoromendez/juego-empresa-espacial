import { describe, expect, it } from 'vitest';
import { ORGANIZACION_ARRENDADOR, ORGANIZACION_BANCO, ORGANIZACION_GOBIERNO, PRESTAMO_INICIAL } from '@light-delay/contrato';
import { encolarTransferencias, transferenciasDe } from './dinero.js';
import { pagarAlquileres, pagarSueldos, cobrar, aceptarRescate, type Finanzas } from './economia.js';
import { CLIENTES_DE_PRUEBA } from './equipoDePrueba.js';
import { crearPartida, EMPRESA_DEL_JUGADOR } from './partida.js';
import type { DatosMundo } from './nucleo.js';

const F: Finanzas = { caja: 1_000_000, sueldos: [{ id: 'p1', mensual: 6_000 }], alquileres: [{ id: 'n', mensual: 20_000 }], participacionDueno: 1, diaPagoSueldos: 1 };
const ctx = { empresaId: 'e-1', idBase: 'x', enMs: 5 };
const suma = (ts: readonly { de: { id: string }; a: { id: string }; monto: number }[], id: string) => ts.reduce((s, t) => s + (t.a.id === id ? t.monto : 0) - (t.de.id === id ? t.monto : 0), 0);

describe('movimientos → transferencias de dos puntas', () => {
  it('sueldo: la empresa paga el sueldo exacto; la persona paga el impuesto al gobierno', () => {
    const ts = transferenciasDe(ctx, pagarSueldos(F).movimientos);
    expect(suma(ts, 'e-1')).toBe(-6_000);
    expect(suma(ts, 'p1')).toBe(5_400);
    expect(suma(ts, ORGANIZACION_GOBIERNO)).toBe(600);
  });
  it('alquiler: la empresa paga el precio y el impuesto encima; el arrendador recibe el precio entero', () => {
    const ts = transferenciasDe(ctx, pagarAlquileres(F).movimientos);
    expect(suma(ts, 'e-1')).toBe(-22_000);
    expect(suma(ts, ORGANIZACION_ARRENDADOR)).toBe(20_000);
    expect(suma(ts, ORGANIZACION_GOBIERNO)).toBe(2_000);
  });
  it('cobro: la empresa recibe todo; el cliente paga el impuesto encima', () => {
    const ts = transferenciasDe(ctx, cobrar(F, 10_000, 'o-cliente-1').movimientos);
    expect(suma(ts, 'e-1')).toBe(10_000);
    expect(suma(ts, 'o-cliente-1')).toBe(-11_000);
    expect(suma(ts, ORGANIZACION_GOBIERNO)).toBe(1_000);
  });
  it('rescate: sale del banco', () => {
    const ts = transferenciasDe(ctx, aceptarRescate(F).movimientos);
    expect(suma(ts, ORGANIZACION_BANCO)).toBe(-100_000);
  });
  it('toda operación conserva el total (la suma de todas las puntas es cero)', () => {
    const ts = transferenciasDe(ctx, [...pagarSueldos(F).movimientos, ...pagarAlquileres(F).movimientos]);
    const cuentas = new Set(ts.flatMap((t) => [t.de.id, t.a.id]));
    expect([...cuentas].reduce((s, c) => s + suma(ts, c), 0)).toBe(0);
    const ids = new Set(ts.map((t) => t.id));
    expect(ids.size).toBe(ts.length);
  });
  it('sin contraparte no hay transferencia', () => {
    expect(transferenciasDe(ctx, [{ concepto: 'cobro', monto: 10 }])).toEqual([]);
  });
  it('las pendientes tienen tope: lo más viejo se descarta', () => {
    let m = { empresas: {}, personas: {}, activos: {} } as unknown as DatosMundo;
    for (let i = 0; i < 300; i++) m = encolarTransferencias(m, [{ id: `t${i}`, de: { tipo: 'organizacion', id: 'a' }, a: { tipo: 'organizacion', id: 'b' }, monto: 1, concepto: 'compra', enMs: 0 }]);
    expect(m.transferenciasPendientes).toHaveLength(200);
    expect(m.transferenciasPendientes![199]!.id).toBe('t299');
  });
});

describe('la partida nueva', () => {
  it('arranca con el préstamo del banco como transferencia pendiente y las simuladas sin caja', () => {
    const n = crearPartida({ semilla: 1, ahoraMs: 0, nombreEmpresa: 'X', rubro: 'logística', duenoUid: 'u', clientes: CLIENTES_DE_PRUEBA });
    expect(n.mundo.transferenciasPendientes).toEqual([
      { id: `prestamo-inicial:${EMPRESA_DEL_JUGADOR}`, de: { tipo: 'organizacion', id: ORGANIZACION_BANCO }, a: { tipo: 'organizacion', id: EMPRESA_DEL_JUGADOR }, monto: PRESTAMO_INICIAL, concepto: 'prestamo', enMs: 0, nota: 'Préstamo inicial' },
    ]);
    expect(n.mundo.empresas[EMPRESA_DEL_JUGADOR]!.finanzas.caja).toBe(PRESTAMO_INICIAL);
    expect(n.mundo.empresas['e-selene']!.finanzas.caja).toBe(0);
    expect(n.mundo.empresas['e-orbital']!.finanzas.caja).toBe(0);
  });
});
