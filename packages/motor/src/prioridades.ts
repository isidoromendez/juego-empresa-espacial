/**
 * Escala de prioridades de lo que pasa en la empresa (charla del 16/12/2026, paso 3 de la implementación).
 * Lo decidido: hay emergencia, urgente, decisión e informativo; la propone el miembro que avisa; la emergencia
 * salta el tope diario y el silencio; lo informativo no suena: espera en el parte, que se ve al abrir la app.
 * Lo propuesto (marcado así en `docs/decisiones.md`): qué prioridad lleva cada tipo de aviso que no la trae.
 */
export const PRIORIDADES = ['emergencia', 'urgente', 'decision', 'informativo'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export const esPrioridad = (x: unknown): x is Prioridad => typeof x === 'string' && (PRIORIDADES as readonly string[]).includes(x);

/** (propuesta) Lo que se avisaba antes de que existiera la escala sigue avisando igual; la caja baja es más urgente que el resto. */
const POR_TIPO: Readonly<Record<string, Prioridad>> = {
  'caja-baja': 'urgente',
  'decision-nueva': 'decision',
  'consulta-de-miembro': 'decision',
  'mensaje-de-persona': 'decision',
  'candidato-nuevo': 'decision',
  'pedido-nuevo': 'decision',
  'pedido-entregado': 'decision',
  'resolvio-un-miembro': 'informativo',
  'parte-de-miembro': 'informativo',
};

/**
 * La prioridad de un aviso: la que propuso quien lo emite (en `datos.prioridad`) si es válida; si no, la del tipo.
 * Lo desconocido es informativo: ante la duda no suena.
 */
export function prioridadDe(tipo: string, datos?: unknown): Prioridad {
  const propuesta = datos && typeof datos === 'object' ? (datos as { prioridad?: unknown }).prioridad : undefined;
  if (esPrioridad(propuesta)) return propuesta;
  return POR_TIPO[tipo] ?? 'informativo';
}

/** Orden para mostrar: lo más urgente primero. */
export const ordenDePrioridad = (p: Prioridad): number => PRIORIDADES.indexOf(p);
