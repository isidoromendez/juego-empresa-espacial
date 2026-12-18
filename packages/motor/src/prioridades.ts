/**
 * Escala de prioridades de lo que pasa en la empresa (charla del 16/12/2026, paso 3 de la implementación).
 * Lo decidido: hay emergencia, urgente, decisión e informativo; la propone el miembro que avisa; la emergencia
 * salta el tope diario y el silencio; lo informativo no suena: espera en el parte, que se ve al abrir la app.
 * Lo propuesto (marcado así en `docs/decisiones.md`): qué prioridad lleva cada tipo de aviso que no la trae.
 */
export const PRIORIDADES = ['emergencia', 'urgente', 'decision', 'informativo'] as const;
export type Prioridad = (typeof PRIORIDADES)[number];

export const esPrioridad = (x: unknown): x is Prioridad => typeof x === 'string' && (PRIORIDADES as readonly string[]).includes(x);

/**
 * Lo único que puede ser una emergencia: una nave en peligro (Isidoro, 18/12/2026: la caja en cero es una urgencia, no una
 * emergencia: se ve a la mañana siguiente y no hace falta despertar al dueño, que puede tener muchas empresas; el nombre es propuesta).
 * Quien avisa tiene que decir cuál (`datos.emergenciaPor`); la emergencia por un motivo que no está acá baja a "urgente".
 * Lo decide el motor, no el miembro ni la IA: "la IA propone, el motor dispone".
 */
export const MOTIVOS_DE_EMERGENCIA = ['nave-en-peligro'] as const;
export const esMotivoDeEmergencia = (x: unknown): boolean => typeof x === 'string' && (MOTIVOS_DE_EMERGENCIA as readonly string[]).includes(x);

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
  if (propuesta === 'emergencia') return emergenciaFrenadaPorMotivo(datos) ? 'urgente' : 'emergencia';
  if (esPrioridad(propuesta)) return propuesta;
  return POR_TIPO[tipo] ?? 'informativo';
}

/** Propuso emergencia por un motivo que no es una emergencia verdadera (o sin motivo): se frena y baja a "urgente". */
export function emergenciaFrenadaPorMotivo(datos: unknown): boolean {
  const d = datos && typeof datos === 'object' ? (datos as { prioridad?: unknown; emergenciaPor?: unknown }) : undefined;
  return d?.prioridad === 'emergencia' && !esMotivoDeEmergencia(d.emergenciaPor);
}

/** Orden para mostrar: lo más urgente primero. */
export const ordenDePrioridad = (p: Prioridad): number => PRIORIDADES.indexOf(p);
