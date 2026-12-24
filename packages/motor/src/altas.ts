/**
 * Pedir que una persona se dé de alta en el proveedor de personas (etapa 4g). El motor no sortea rasgos, defectos ni
 * relaciones: deja el pedido en el mundo y la capa de entrada lo lleva. Funciones puras.
 */
import { MAX_ALTAS_PENDIENTES } from '@light-delay/contrato';
import type { AltaPendiente, DatosMundo } from './nucleo.js';

/**
 * El interés de área que trae un puesto: sin tablas ni nombres de tema, vale para cualquier puesto y rubro. Qué eventos le
 * importan a alguien con ese interés lo decide el clasificador de la bandeja, no el motor.
 */
export const interesDeArea = (puesto: string, empresa: string): string => `Todo lo que pasa en ${empresa} y tenga que ver con mi puesto: ${puesto}.`.slice(0, 300);

/** Lo que el alta lleva de su puesto: el rol (para que el modelo escriba el interés) y la plantilla de respaldo. */
export const areaDelRol = (puesto: string, empresa: string, rubro: string): Pick<AltaPendiente, 'area' | 'rol'> => ({
  area: interesDeArea(puesto, empresa),
  rol: { puesto: puesto.slice(0, 80), empresa: empresa.slice(0, 80), rubro: rubro.slice(0, 120) },
});

export function pedirAlta(mundo: DatosMundo, alta: AltaPendiente): DatosMundo {
  return { ...mundo, altasPendientes: [...(mundo.altasPendientes ?? []), alta].slice(-MAX_ALTAS_PENDIENTES) };
}
