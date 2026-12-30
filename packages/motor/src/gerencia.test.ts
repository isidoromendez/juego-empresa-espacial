import { describe, expect, it } from 'vitest';
import { criteriosDe } from '@light-delay/personas';
import { gerenteDe } from './gerencia.js';
import { agregarDato, type DatoDeMemoria, type MemoriaDeMiembro } from '@light-delay/personas';
import type { DatosMundo, Persona } from './nucleo.js';

const HORA = 3_600_000;
const persona = (id: string, puesto: string, rasgos: Partial<Persona['rasgos']> = {}): Persona => ({
  id,
  nombre: id,
  puesto,
  empresaId: 'e1',
  ubicacion: { x: 0, y: 0, z: 0 } as never,
  rasgos: { cautela: 0.5, ambicion: 0.5, empatia: 0.5, disciplina: 0.5, ...rasgos },
  defectos: [],
  relaciones: {},
});
const dato = (id: string, estructura: Record<string, unknown>, extra: Partial<DatoDeMemoria> = {}): DatoDeMemoria => ({ id, clase: 'criterio', texto: id, estructura, origen: 'dueno-en-chat', desdeMs: 0, ...extra });
const memoria = (...datos: DatoDeMemoria[]): MemoriaDeMiembro => datos.reduce((m, d) => agregarDato(m, d, 0), { personaId: 'g', datos: [] } as MemoriaDeMiembro);

describe('gerencia', () => {
  it('quien lleva la empresa es el primer miembro (dato del mundo), sin importar el nombre de su puesto', () => {
    const g = persona('g', 'Asistente');
    const mundo = { empresas: {}, activos: {}, contadorMatriculas: 0, primerMiembroId: 'g', personas: { g, p: persona('p', 'Gerente de operaciones'), o: { ...persona('o', 'Asistente'), empresaId: 'e2' } } } as DatosMundo;
    expect(gerenteDe(mundo, 'e1')?.id).toBe('g');
    expect(gerenteDe(mundo, 'e2')).toBeUndefined();
    expect(gerenteDe({ ...mundo, llevaLaEmpresaId: 'p' }, 'e1')?.id).toBe('p');
    expect(gerenteDe({ ...mundo, primerMiembroId: undefined } as DatosMundo, 'e1')).toBeUndefined();
  });

  it('los criterios se leen de la memoria: manda lo último que dijo el dueño, y lo vencido no cuenta', () => {
    const m = memoria(
      dato('viejo', { autonomia: 'consulta-siempre' }, { desdeMs: 1 * HORA }),
      dato('nuevo', { autonomia: 'decide-solo', pagoMaximoSinConsultar: 50_000 }, { desdeMs: 5 * HORA }),
      dato('vencido', { pagoMaximoSinConsultar: 1 }, { desdeMs: 9 * HORA, venceMs: 10 * HORA }),
      dato('basura', { autonomia: 'cualquier-cosa', pagoMaximoSinConsultar: 'mucho' }, { desdeMs: 8 * HORA }),
    );
    expect(criteriosDe(m, 20 * HORA)).toEqual({ autonomia: 'decide-solo', pagoMaximoSinConsultar: 50_000 });
    expect(criteriosDe({ personaId: 'g', datos: [] }, 0)).toEqual({});
  });
});
