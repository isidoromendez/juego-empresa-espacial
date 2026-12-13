/** Cada cuánto, como mucho, se vuelve a poner el mundo al día cuando la app vuelve a primer plano. */
export const MIN_ENTRE_APERTURAS_MS = 60_000;

/** ¿Toca volver a abrir la sesión? Función pura. */
export const tocaAbrir = (ultimaMs: number | null, ahoraMs: number): boolean => ultimaMs === null || ahoraMs - ultimaMs >= MIN_ENTRE_APERTURAS_MS;
