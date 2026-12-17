/** Las novedades del equipo que se ven en Hoy (los partes de los miembros). Lógica pura, sin Firebase. */
export const PRIORIDADES = ['emergencia', 'urgente', 'decision', 'informativo'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export interface NovedadDelEquipo {
  readonly id: string;
  readonly prioridad: Prioridad;
  readonly nombre: string | null;
  readonly texto: string;
  readonly enMs: number;
}

export const ETIQUETA_DE_PRIORIDAD: Record<Prioridad, string> = {
  emergencia: 'Emergencia',
  urgente: 'Urgente',
  decision: 'Te consulta',
  informativo: 'Parte',
};

/** Lee un documento de `partes`; lo que no tiene la forma esperada se descarta. */
export function leerNovedad(id: string, d: Record<string, unknown>): NovedadDelEquipo | null {
  const prioridad = PRIORIDADES.find((p) => p === d['prioridad']);
  if (!prioridad || typeof d['texto'] !== 'string' || !d['texto'] || typeof d['enMs'] !== 'number') return null;
  return { id, prioridad, nombre: typeof d['nombre'] === 'string' ? d['nombre'] : null, texto: d['texto'], enMs: d['enMs'] };
}

/** Primero lo que pide tu atención (lo más urgente arriba); después los partes, de lo más nuevo a lo más viejo. */
export function ordenarNovedades(xs: readonly NovedadDelEquipo[]): readonly NovedadDelEquipo[] {
  return [...xs].sort((a, b) => {
    const pa = PRIORIDADES.indexOf(a.prioridad);
    const pb = PRIORIDADES.indexOf(b.prioridad);
    const aviso = (p: number) => (p < PRIORIDADES.indexOf('informativo') ? 0 : 1);
    if (aviso(pa) !== aviso(pb)) return aviso(pa) - aviso(pb);
    if (aviso(pa) === 0 && pa !== pb) return pa - pb;
    return b.enMs - a.enMs;
  });
}

/** "hace 5 min", "hace 3 h", "hace 2 días". */
export function haceCuanto(ms: number, ahora: number): string {
  const min = Math.max(0, Math.round((ahora - ms) / 60_000));
  if (min < 1) return 'recién';
  if (min < 60) return `hace ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.round(h / 24);
  return `hace ${d} ${d === 1 ? 'día' : 'días'}`;
}
