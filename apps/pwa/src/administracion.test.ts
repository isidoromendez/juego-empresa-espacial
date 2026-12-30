import { describe, expect, it } from 'vitest';
import { atrasoEnMinutos, renglonesDelMiembro } from './administracionVista.js';

const T0 = Date.parse('2026-12-25T15:00:00Z');

describe('la vista de administración de un miembro', () => {
  it('cuenta cada despertador con su nota y las tareas que se le sumaron', () => {
    const r = renglonesDelMiembro({ id: 'p-1', nombre: 'Ana', despertadoresPendientes: [{ enMs: T0, nota: 'Mirar los informes', tambien: [{ pedidaMs: T0 + 60_000, nota: 'Avisarle al jefe' }] }], entradasSinVer: false });
    expect(r).toHaveLength(2);
    expect(r[0]).toContain('"Mirar los informes"');
    expect(r[1]).toContain('"Avisarle al jefe" (la había pedido para el');
  });
  it('marca el despertador vencido sin atender y las novedades sin ver; sin nada pendiente lo dice', () => {
    const r = renglonesDelMiembro({ id: 'p-1', nombre: 'Ana', despertadoresPendientes: [], despertadorVencido: { hastaMs: T0, nota: 'Avisar' }, entradasSinVer: true });
    expect(r[0]).toContain('vencido sin atender');
    expect(r[1]).toContain('novedades');
    expect(renglonesDelMiembro({ id: 'p-2', nombre: 'Bruno', despertadoresPendientes: [], entradasSinVer: false })).toEqual(['No tiene nada pendiente: ningún despertador ni novedades sin ver']);
  });
  it('el atraso del mundo se mide en minutos y nunca es negativo', () => {
    expect(atrasoEnMinutos(T0 + 30 * 60_000, T0)).toBe(30);
    expect(atrasoEnMinutos(T0, T0 + 5000)).toBe(0);
  });

  it('muestra por qué no se despertó a un miembro con novedades sin ver', () => {
    const r = renglonesDelMiembro({ id: 'p-1', nombre: 'Ana', despertadoresPendientes: [], entradasSinVer: true, sinDespertar: 'No se lo despierta: ya gastó su cupo diario de 20 llamadas a la IA' });
    expect(r).toContain('Por qué no se lo despertó: No se lo despierta: ya gastó su cupo diario de 20 llamadas a la IA');
  });
});
