/** Las tres pestañas de la consola: Operaciones (la principal), Canales y Equipo. */
export const PESTANAS = [
  { id: 'operaciones', titulo: 'Operaciones', vacio: 'Sin operaciones en curso.' },
  { id: 'canales', titulo: 'Canales', vacio: 'Sin canales abiertos todavía.' },
  { id: 'equipo', titulo: 'Equipo', vacio: 'Todavía no hay nadie en el equipo.' },
] as const;

export type PestanaId = (typeof PESTANAS)[number]['id'];

export const PESTANA_INICIAL: PestanaId = 'operaciones';

/** La pestaña con la que abre la app: la que pide la dirección (`?pestana=canales`, de los avisos) o la inicial. */
export function pestanaDeLaDireccion(busqueda: string): PestanaId {
  const pedida = new URLSearchParams(busqueda).get('pestana');
  return PESTANAS.find((p) => p.id === pedida)?.id ?? PESTANA_INICIAL;
}
