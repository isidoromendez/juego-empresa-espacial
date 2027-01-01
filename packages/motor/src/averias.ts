/**
 * Lo que les pasa a las naves (docs/ideas.md, 19). El motor no decide nada: cada vuelo pone a prueba la nave (el proveedor de
 * activos dice qué se rompe) y lo que pasa se avisa una sola vez a quien va a bordo. Reparar es cosa de `reparaciones.ts`.
 */
import type { OperacionDeActivo } from '@light-delay/contrato';
import type { Manejador, NuevoEvento, Salida } from './agenda.js';
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { encolarOperacionesDeActivos } from './combustibleDeNaves.js';
import type { Activo, DatosMundo, Nucleo } from './nucleo.js';

export const USO_DE_NAVE = 'uso-de-nave';
/** Un rato después de un uso el mundo se vuelve a mirar, para avisar lo que haya pasado. */
export const REVISION_DE_NAVE = 'revision-de-nave';
const REVISAR_EN_MS = 60_000;
const MAXIMO_DE_INCIDENTES_AVISADOS = 100;

/** El uso de la nave en un vuelo cae entre el 25 % y el 75 % del viaje. */
export function eventoDeUso(azar: EstadoAzar, activoId: string, salidaMs: number, llegadaMs: number): { readonly evento: NuevoEvento; readonly azar: EstadoAzar } {
  const f = enteroEntre(azar, 25, 75);
  return { evento: { en: salidaMs + Math.round(((llegadaMs - salidaMs) * f.valor) / 100), tipo: USO_DE_NAVE, datos: { activoId } }, azar: f.azar };
}

export const manejadorUsoDeNave: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { activoId } = evento.datos as { activoId: string };
  const nave = mundo.activos[activoId];
  if (!nave?.unidadId) return { mundo, azar };
  const op: OperacionDeActivo = { tipo: 'usar', id: `usar:${activoId}:${evento.en}`, unidadId: nave.unidadId, enMs: evento.en };
  return { mundo: encolarOperacionesDeActivos(mundo, [op]), azar, nuevos: [{ en: evento.en + REVISAR_EN_MS, tipo: REVISION_DE_NAVE, datos: { activoId } }] };
};

/** No hace nada por sí mismo: existe para que el mundo avance y `avisarIncidentes` mire la nave ya al día. */
export const manejadorRevisionDeNave: Manejador<DatosMundo> = ({ mundo, azar }) => ({ mundo, azar });

/** Lo que les pasó a las naves y todavía no se avisó. Le llega a quien va a bordo; sin nadie a bordo, a quien le interese la nave. */
export function avisarIncidentes(nucleo: Nucleo): { readonly nucleo: Nucleo; readonly salidas: readonly Salida[] } {
  const avisados = new Set(nucleo.mundo.incidentesAvisados ?? []);
  const nuevos: string[] = [];
  const salidas: Salida[] = [];
  for (const nave of Object.values(nucleo.mundo.activos)) {
    for (const i of nave.fisica?.incidentes ?? []) {
      if (avisados.has(i.id)) continue;
      nuevos.push(i.id);
      salidas.push({ tipo: 'incidente-de-nave', datos: { empresaId: nave.empresaId, activoId: nave.id, ...(nave.pilotoId ? { paraPersonaId: nave.pilotoId } : {}), texto: textoDelIncidente(nave, i.texto) } });
    }
  }
  if (!nuevos.length) return { nucleo, salidas };
  return { nucleo: { ...nucleo, mundo: { ...nucleo.mundo, incidentesAvisados: [...(nucleo.mundo.incidentesAvisados ?? []), ...nuevos].slice(-MAXIMO_DE_INCIDENTES_AVISADOS) } }, salidas };
}

const textoDelIncidente = (nave: Activo, que: string): string =>
  `La nave ${nave.matricula} (${nave.id}): ${que} Lleva ${nave.fisica?.repuestosKg ?? 0} kg de repuestos a bordo.`;
