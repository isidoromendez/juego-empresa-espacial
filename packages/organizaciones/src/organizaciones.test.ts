import { describe, expect, it } from 'vitest';
import { nuevoAzar } from '@light-delay/comun';
import { PRESTAMO_INICIAL, TOTAL_DE_CREDITOS_DEL_MUNDO, type Parte } from '@light-delay/contrato';
import { aplicar, aplicarTodas, claveDe, libroVacio, totalDelLibro, type Libro } from './libro.js';
import { impuestoDe, planificarCompra, planificarSueldo } from './impuestos.js';
import { generarMundoEconomico, organizacionDeJugador } from './mundoInicial.js';
import { prestamoInicial } from './prestamo.js';

const org = (id: string): Parte => ({ tipo: 'organizacion', id });
const pers = (id: string): Parte => ({ tipo: 'persona', id });
const libroCon = (saldos: Record<string, number>): Libro => ({ saldos, aplicadas: [] });

describe('libro de cuentas', () => {
  it('mueve plata con dos puntas y conserva el total', () => {
    const l = libroCon({ 'o:a': 100, 'o:b': 20 });
    const r = aplicar(l, { id: 't1', de: org('a'), a: org('b'), monto: 30, concepto: 'compra', enMs: 0 });
    expect(r.ok && r.libro.saldos).toEqual({ 'o:a': 70, 'o:b': 50 });
    expect(r.ok && totalDelLibro(r.libro)).toBe(120);
  });
  it('rechaza si no alcanza y no toca nada', () => {
    const l = libroCon({ 'o:a': 10 });
    expect(aplicar(l, { id: 't1', de: org('a'), a: org('b'), monto: 30, concepto: 'compra', enMs: 0 }).ok).toBe(false);
  });
  it('es idempotente: aplicar dos veces la misma transferencia es aplicarla una', () => {
    const t = { id: 't1', de: org('a'), a: org('b'), monto: 30, concepto: 'compra' as const, enMs: 0 };
    const una = aplicar(libroCon({ 'o:a': 100 }), t);
    const dos = una.ok ? aplicar(una.libro, t) : una;
    expect(dos.ok && dos.libro.saldos['o:a']).toBe(70);
  });
  it('todo o nada: si la segunda falla, la primera no queda aplicada', () => {
    const l = libroCon({ 'o:a': 50 });
    const r = aplicarTodas(l, [
      { id: 't1', de: org('a'), a: org('b'), monto: 30, concepto: 'compra', enMs: 0 },
      { id: 't2', de: org('a'), a: org('c'), monto: 30, concepto: 'impuesto', enMs: 0 },
    ]);
    expect(r.ok).toBe(false);
    expect(l.saldos['o:a']).toBe(50);
  });
  it('misma cuenta en las dos puntas es inválido', () => {
    expect(aplicar(libroCon({ 'o:a': 5 }), { id: 't', de: org('a'), a: org('a'), monto: 1, concepto: 'compra', enMs: 0 }).ok).toBe(false);
  });
  it('distingue organizaciones y personas con el mismo id', () => {
    expect(claveDe(org('x'))).not.toBe(claveDe(pers('x')));
  });
});

describe('impuestos', () => {
  it('en una compra el comprador paga el precio y el impuesto encima', () => {
    const ts = planificarCompra({ id: 'op', comprador: org('c'), vendedor: org('v'), gobierno: org('g'), precio: 1000, tasa: 0.1, concepto: 'compra', enMs: 0 });
    const r = aplicarTodas(libroCon({ 'o:c': 1100 }), ts);
    expect(r.ok && r.libro.saldos).toEqual({ 'o:c': 0, 'o:v': 1000, 'o:g': 100 });
  });
  it('si el comprador no llega al precio más el impuesto, se rechaza entera', () => {
    const ts = planificarCompra({ id: 'op', comprador: org('c'), vendedor: org('v'), gobierno: org('g'), precio: 1000, tasa: 0.1, concepto: 'compra', enMs: 0 });
    expect(aplicarTodas(libroCon({ 'o:c': 1050 }), ts).ok).toBe(false);
  });
  it('en un sueldo la empresa paga el sueldo exacto y la persona paga el impuesto', () => {
    const ts = planificarSueldo({ id: 's', empresa: org('e'), persona: pers('p'), gobierno: org('g'), sueldo: 6000, tasa: 0.1, enMs: 0 });
    const r = aplicarTodas(libroCon({ 'o:e': 6000 }), ts);
    expect(r.ok && r.libro.saldos).toEqual({ 'o:e': 0, 'p:p': 5400, 'o:g': 600 });
  });
  it('impuesto redondeado a entero', () => {
    expect(impuestoDe(333, 0.1)).toBe(33);
  });
});

describe('mundo económico inicial', () => {
  it('reparte exactamente el total del mundo', () => {
    for (const semilla of [1, 2, 3, 99, 12345]) {
      const { organizaciones } = generarMundoEconomico(nuevoAzar(semilla));
      expect(organizaciones.reduce((s, o) => s + o.caja, 0)).toBe(TOTAL_DE_CREDITOS_DEL_MUNDO);
    }
  });
  it('tiene las organizaciones fijas y de cuatro a seis clientes', () => {
    const { organizaciones } = generarMundoEconomico(nuevoAzar(7));
    const por = (f: string) => organizaciones.filter((o) => o.funcion === f).length;
    expect([por('gobierno'), por('banco'), por('arrendador'), por('taller'), por('astillero'), por('productor-de-combustible'), por('estacion-de-carga'), por('lanzadora'), por('consumo-final')]).toEqual([1, 1, 1, 1, 2, 2, 2, 2, 1]);
    expect(por('cliente')).toBeGreaterThanOrEqual(4);
    expect(por('cliente')).toBeLessThanOrEqual(6);
  });
  it('el gobierno guarda la tasa de impuesto y es la única organización de tipo gobierno', () => {
    const { organizaciones } = generarMundoEconomico(nuevoAzar(7));
    expect(organizaciones.filter((o) => o.tipo === 'gobierno').map((o) => o.politica?.tasaDeImpuesto)).toEqual([0.1]);
  });
  it('es determinístico por semilla y los ids son únicos', () => {
    const a = generarMundoEconomico(nuevoAzar(5)).organizaciones;
    expect(generarMundoEconomico(nuevoAzar(5)).organizaciones).toEqual(a);
    expect(new Set(a.map((o) => o.id)).size).toBe(a.length);
  });
  it('los clientes nacen con plata suficiente para comprar', () => {
    const { organizaciones } = generarMundoEconomico(nuevoAzar(5));
    for (const c of organizaciones.filter((o) => o.funcion === 'cliente')) expect(c.caja).toBeGreaterThan(300_000);
  });
});

describe('préstamo inicial', () => {
  it('pasa la plata del banco a la empresa y conserva el total', () => {
    const { organizaciones } = generarMundoEconomico(nuevoAzar(5));
    const empresa = organizacionDeJugador({ id: 'e-jugador', nombre: 'Mi empresa', rubro: 'logística', duenoUid: 'u1', cultura: 'Prolija' });
    const saldos = Object.fromEntries([...organizaciones, empresa].map((o) => [`o:${o.id}`, o.caja]));
    const { acuerdo, transferencia } = prestamoInicial({ banco: org('o-banco'), empresa: org(empresa.id), enMs: 0 });
    const antes = totalDelLibro(libroCon(saldos));
    const r = aplicar(libroCon(saldos), transferencia);
    expect(r.ok && r.libro.saldos['o:e-jugador']).toBe(PRESTAMO_INICIAL);
    expect(r.ok && totalDelLibro(r.libro)).toBe(antes);
    expect(acuerdo.capital).toBe(PRESTAMO_INICIAL);
  });
});
