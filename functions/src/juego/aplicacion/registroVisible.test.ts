import { EQUIPO_DE_PRUEBA, crearPartida } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { anexosDeEventos } from './eventos.js';
import { anexosDeActividad, anexosDeConversaciones, canalDeConversacion } from './registroVisible.js';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const nucleo = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const [a, b] = Object.values(nucleo.mundo.personas).filter((p) => p.empresaId === 'e-jugador' && !p.candidatura);

describe('lo que queda a la vista del dueño', () => {
  it('una charla entre compañeros queda como un canal de solo lectura, con los dos integrantes y el mismo id en las dos direcciones', () => {
    const salida = (de: string, para: string) => ({ tipo: 'mensaje-de-companero', datos: { empresaId: 'e-jugador', personaId: de, paraPersonaId: para, texto: 'X te escribe: hola', mensaje: 'hola' } });
    const ida = anexosDeConversaciones([salida(a!.id, b!.id)], T0, nucleo);
    const vuelta = anexosDeConversaciones([salida(b!.id, a!.id)], T0 + 1000, nucleo);
    expect(ida).toHaveLength(2);
    expect(ida[0]!.ruta).toBe(`empresas/e-jugador/canales/${canalDeConversacion(a!.id, b!.id)}`);
    expect(vuelta[0]!.ruta).toBe(ida[0]!.ruta);
    expect(ida[0]!.datos).toMatchObject({ tipo: 'conversacion', miembros: [{ nombre: a!.nombre }, { nombre: b!.nombre }] });
    expect(ida[1]!.datos).toMatchObject({ de: 'persona', deNombre: a!.nombre, texto: 'hola' });
    expect(ida[1]!.marcasDeTiempo).toEqual(['visibleDesde']);
  });

  it('lo que no es una charla entre dos personas del equipo no deja canal', () => {
    expect(anexosDeConversaciones([{ tipo: 'mensaje-de-companero', datos: { empresaId: 'e-jugador', personaId: a!.id, paraPersonaId: 'p-que-no-existe', mensaje: 'hola' } }], T0, nucleo)).toHaveLength(0);
    expect(anexosDeConversaciones([{ tipo: 'x', datos: { empresaId: 'e-jugador', personaId: a!.id } }], T0, nucleo)).toHaveLength(0);
  });

  it('lo que hace un miembro queda como un hecho suyo, y lo que le pasa a otra persona (una contratación) no', () => {
    const hechos = anexosDeActividad(
      [
        { tipo: 'resolvio-un-miembro', datos: { empresaId: 'e-jugador', personaId: a!.id, que: 'acepto-pedido' } },
        { tipo: 'contratacion', datos: { empresaId: 'e-jugador', personaId: b!.id } },
      ],
      T0,
      nucleo,
    );
    const quienes = hechos.filter((x) => x.datos['tipo'] === 'hecho');
    expect(quienes).toHaveLength(1);
    expect(quienes[0]!.datos).toMatchObject({ personaId: a!.id, nombre: a!.nombre, que: 'acepto-pedido', enMs: T0 });
    expect(hechos.some((x) => x.datos['tipo'] === 'caja')).toBe(true); // y un punto con la caja de ese momento
  });

  it('los movimientos suman ingresos y gastos, con la hora del movimiento, y dejan un punto de caja', () => {
    const r = anexosDeActividad([{ tipo: 'movimientos', datos: { empresaId: 'e-jugador', enMs: T0 - 5000, movimientos: [{ concepto: 'cobro', monto: 900 }, { concepto: 'impuesto', monto: -90 }, { concepto: 'sueldos', monto: -300 }] } }], T0, nucleo);
    expect(r.find((x) => x.datos['tipo'] === 'flujo')!.datos).toMatchObject({ enMs: T0 - 5000, ingresos: 900, gastos: 390 });
    expect(r.find((x) => x.datos['tipo'] === 'caja')!.datos['caja']).toBe(nucleo.mundo.empresas['e-jugador']!.finanzas.caja);
  });

  it('no registra lo de otras empresas ni lo que no mueve plata', () => {
    expect(anexosDeActividad([{ tipo: 'movimientos', datos: { empresaId: 'e-selene', enMs: T0, movimientos: [{ concepto: 'cobro', monto: 5 }] } }], T0, nucleo)).toHaveLength(0);
    expect(anexosDeActividad([{ tipo: 'movimientos', datos: { empresaId: 'e-jugador', enMs: T0, movimientos: [] } }], T0, nucleo)).toHaveLength(0);
  });

  it('pasa por el mismo lugar que el registro de eventos (todo hecho pasa por anexosDeEventos)', () => {
    const r = anexosDeEventos([{ tipo: 'mensaje-de-companero', datos: { empresaId: 'e-jugador', personaId: a!.id, paraPersonaId: b!.id, texto: 't', mensaje: 'hola' } }], T0, nucleo);
    expect(r.some((x) => x.ruta?.startsWith('eventos/'))).toBe(true);
    expect(r.some((x) => x.ruta?.includes('/canales/conv-'))).toBe(true);
    expect(r.some((x) => x.ruta?.includes('/actividad/'))).toBe(true);
  });
});
