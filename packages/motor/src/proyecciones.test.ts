import { PRESTAMO_INICIAL } from '@light-delay/contrato';
import { describe, expect, it } from 'vitest';
import { elegirDiaDePagoSueldos } from './economia.js';
import { crearNucleoVacio, nuevaEmpresa, type Nucleo, type Persona } from './nucleo.js';
import { RELACION_INICIAL, ajustarRelacion } from '@light-delay/personas';
import { proyectar } from './proyecciones.js';
import { planificarViajeALaLuna } from './trayectoria.js';

const T0 = Date.parse('2026-12-12T00:00:00Z');

function mundo(): Nucleo {
  const e = nuevaEmpresa('e1', 'Transportes Lunares', 'logística', 'u1');
  const piloto: Persona = {
    id: 'p1',
    nombre: 'Lucía Pérez',
    puesto: 'Piloto',
    empresaId: 'e1',
    ubicacion: { tipo: 'tierra', latitudGrados: -34.6, longitudGrados: -58.4 },
    rasgos: { cautela: 0.123, ambicion: 0.456, empatia: 0.789, disciplina: 0.321 },
    defectos: ['rencoroso', 'impuntual'],
    relaciones: { e1: ajustarRelacion(RELACION_INICIAL, { confianza: 0.1 }) },
  };
  const n = crearNucleoVacio(1, T0);
  return {
    ...n,
    mundo: {
      ...n.mundo,
      empresas: { e1: { ...e, finanzas: { ...elegirDiaDePagoSueldos(e.finanzas, 10), sueldos: [{ id: 'p1', mensual: 6000 }] } } },
      personas: { p1: piloto },
      activos: {
        a1: {
          id: 'a1',
          empresaId: 'e1',
          matricula: 'LN-CG-0001',
          modelo: 'Carguero chico',
          estado: 'en-viaje',
          ubicacion: { tipo: 'transito', posicionKm: [1, 2, 3] },
          trayectoria: planificarViajeALaLuna({ salidaMs: T0, cantidadDePuntos: 4 }),
        },
      },
    },
  };
}

describe('proyectar', () => {
  it('genera los documentos de lectura, ordenados por ruta', () => {
    const rutas = proyectar(mundo()).map((p) => p.ruta);
    expect(rutas).toEqual([
      'empresas/e1',
      'empresas/e1/activos/a1',
      'empresas/e1/canales/c-p1',
      'empresas/e1/canales/ce-e1',
      'empresas/e1/canales/n-a1-alertas',
      'empresas/e1/canales/n-a1-puente',
      'empresas/e1/canales/n-a1-telemetria',
      'empresas/e1/legajos/p1',
      'empresas/e1/privado/finanzas',
      'personas/p1',
    ]);
  });

  it('el legajo trae el sueldo y el trato en palabras; las finanzas, la caja y el gasto', () => {
    const n = mundo();
    const conTrato = { ...n, mundo: { ...n.mundo, personas: { ...n.mundo.personas, p1: { ...n.mundo.personas['p1']!, trato: ['todavía no te conoce bien'] } } } };
    const p = Object.fromEntries(proyectar(conTrato).map((x) => [x.ruta, x.datos]));
    expect(p['empresas/e1/legajos/p1']).toEqual({
      nombre: 'Lucía Pérez',
      puesto: 'Piloto',
      sueldo: 6000,
      trato: ['todavía no te conoce bien'],
    });
    expect(p['empresas/e1/privado/finanzas']).toEqual({ caja: PRESTAMO_INICIAL, gastoMensual: 6000, diaPagoSueldos: 10, participacionDueno: 1 });
  });

  it('NUNCA filtra rasgos, defectos ni números de la relación', () => {
    const texto = JSON.stringify(proyectar(mundo()));
    for (const prohibido of ['rasgos', 'cautela', 'ambicion', 'empatia', 'disciplina', 'defectos', 'rencoroso', 'impuntual', 'confianza', 'lealtad', 'roces', '0.123', '0.789', 'relaciones']) {
      expect(texto).not.toContain(prohibido);
    }
  });

  it('no filtra las coordenadas exactas de una persona ni del tránsito, solo el lugar', () => {
    const p = Object.fromEntries(proyectar(mundo()).map((x) => [x.ruta, x.datos]));
    expect(p['personas/p1']).toEqual({ nombre: 'Lucía Pérez', puesto: 'Piloto', empresaId: 'e1', lugar: 'tierra' });
    expect(JSON.stringify(p['personas/p1'])).not.toContain('34.6');
  });

  it('es determinística y no muta el núcleo', () => {
    const n = mundo();
    const copia = JSON.stringify(n);
    expect(proyectar(n)).toEqual(proyectar(n));
    expect(JSON.stringify(n)).toBe(copia);
  });

  it('las proyecciones son JSON puro (sobreviven a una ida y vuelta)', () => {
    const p = proyectar(mundo());
    expect(JSON.parse(JSON.stringify(p))).toEqual(p);
  });

  it('un núcleo vacío no proyecta nada', () => {
    expect(proyectar(crearNucleoVacio(1, T0))).toEqual([]);
  });
});
