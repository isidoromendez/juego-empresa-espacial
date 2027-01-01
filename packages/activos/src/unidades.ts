/**
 * Unidades concretas: nacen de una serie con una condición y defectos latentes ocultos, y guardan su historial.
 * Determinístico por semilla.
 */
import { type EstadoAzar, siguiente } from '@light-delay/comun';
import { modoDeUnDefecto } from './averias.js';
import type { DefectoLatente, Serie, Unidad } from './tipos.js';

const COMPONENTES: readonly DefectoLatente['componente'][] = ['motor', 'tanque', 'aviónica', 'estructura'];

export function generarUnidad(args: { readonly id: string; readonly serie: Serie; readonly duenoId: string; readonly enMs: number; readonly usada: boolean; readonly azar: EstadoAzar }): { readonly unidad: Unidad; readonly azar: EstadoAzar } {
  let azar = args.azar;
  const sortear = () => {
    const s = siguiente(azar);
    azar = s.azar;
    return s.valor;
  };
  const condicion = args.usada ? Math.round((0.55 + sortear() * 0.3) * 100) / 100 : 1;
  const defectos: DefectoLatente[] = [];
  for (const componente of COMPONENTES) {
    const tiene = sortear() < (args.usada ? 0.35 : 0.08);
    const p = Math.round((0.002 + sortear() * 0.02) * 10_000) / 10_000;
    if (tiene) defectos.push({ componente, probabilidadPorUso: p, ...modoDeUnDefecto(`${args.azar.semilla}:${args.id}`, componente) });
  }
  return {
    unidad: { id: args.id, serieId: args.serie.id, duenoId: args.duenoId, condicion, defectos, combustibleKg: 0, historial: [{ enMs: args.enMs, tipo: 'fabricada', nota: `Unidad de la serie ${args.serie.nombre}${args.usada ? ' (usada)' : ''}.` }] },
    azar,
  };
}
