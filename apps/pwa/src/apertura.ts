/** Cada cuánto, como mucho, se vuelve a poner el mundo al día (al volver a primer plano y mientras la app está abierta: así las respuestas de los miembros aparecen solas, sin recargar). */
export const MIN_ENTRE_APERTURAS_MS = 30_000;

/** ¿Toca volver a abrir la sesión? Función pura. */
export const tocaAbrir = (ultimaMs: number | null, ahoraMs: number): boolean => ultimaMs === null || ahoraMs - ultimaMs >= MIN_ENTRE_APERTURAS_MS;
