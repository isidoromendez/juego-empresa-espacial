/** Las cuatro pestañas de la consola (docs/ui.md, maquetas V4). */
export const PESTANAS = [
  { id: 'hoy', titulo: 'Hoy', vacio: 'Sin novedades. Cuando haya partes y decisiones, van a aparecer acá.' },
  { id: 'canales', titulo: 'Canales', vacio: 'Sin canales abiertos todavía.' },
  { id: 'operaciones', titulo: 'Operaciones', vacio: 'Sin operaciones en curso.' },
  { id: 'equipo', titulo: 'Equipo', vacio: 'Todavía no hay nadie en el equipo.' },
] as const;

export type PestanaId = (typeof PESTANAS)[number]['id'];

export const PESTANA_INICIAL: PestanaId = 'hoy';
