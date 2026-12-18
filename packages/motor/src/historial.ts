/**
 * Historial de resultados de un miembro (paso 6; **propuesta**, docs/decisiones.md, "Posturas, historial y lectura").
 * Lo escribe **solo el motor**, en el momento en que procesa un evento: nunca la IA ni el chat. Es genérico: sirve
 * para cualquier miembro porque un hecho no dice "pedido entregado" sino tres datos abiertos:
 * - `clase`: acierto, error o dudoso (lo que dependió de la suerte o no se sabe de quién fue);
 * - `area`: pedidos, gente, mantenimiento… (una etiqueta nueva no necesita código);
 * - `sujeto`: opcional, un cliente, una ruta…
 * Los contadores son una tabla clase × área (× sujeto) con topes, para que el documento del mundo no crezca sin
 * límite. Los hechos recientes son los que la lectura periódica (más adelante) todavía no vio. Los dudosos se
 * cuentan aparte y no mueven la confianza. Funciones puras. No importa `nucleo.ts` (sin ciclos).
 */
export const CLASES_DE_HECHO = ['acierto', 'error', 'dudoso'] as const;
export type ClaseDeHecho = (typeof CLASES_DE_HECHO)[number];

export interface Hecho {
  readonly enMs: number;
  readonly clase: ClaseDeHecho;
  readonly area: string;
  readonly sujeto?: string | undefined;
}

export interface Historial {
  readonly personaId: string;
  /** `clase|area` → cuántos. Los totales de siempre. */
  readonly totales: Readonly<Record<string, number>>;
  /** `clase|area|sujeto` → cuántos. Con tope: al llenarse sale el de menos hechos. */
  readonly porSujeto: Readonly<Record<string, number>>;
  /** Los últimos hechos, del más viejo al más nuevo. */
  readonly recientes: readonly Hecho[];
  /** La marca de lectura: lo anterior o igual a esta hora ya lo leyó la lectura periódica (se descarta; los contadores quedan). */
  readonly leidoHastaMs?: number | undefined;
  /** Cuándo anotó su primer hecho (la semana de la primera lectura cuenta desde acá aunque los recientes se renueven). */
  readonly desdeMs?: number | undefined;
  /** Cuándo fue la última lectura (para espaciarlas). */
  readonly leidaEnMs?: number | undefined;
}

/** (propuesta) Cuándo toca una lectura: al menos 3 hechos nuevos y 7 días desde la última (o desde el primer hecho). */
export const LECTURA_MIN_HECHOS = 3;
export const LECTURA_CADA_MS = 7 * 86_400_000;

/** (propuesta) Topes para que el mundo, que vive en un solo documento, no crezca sin límite. */
export const MAX_TOTALES = 40;
export const MAX_POR_SUJETO = 60;
export const MAX_RECIENTES = 10;
export const MAX_LARGO_DE_ETIQUETA = 40;

export class HechoInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'HechoInvalido';
  }
}

export interface ConHistoriales {
  readonly historiales?: Readonly<Record<string, Historial>>;
}

export const historialDe = (mundo: ConHistoriales, personaId: string): Historial =>
  mundo.historiales?.[personaId] ?? { personaId, totales: {}, porSujeto: {}, recientes: [] };

export function conHistorial<T extends ConHistoriales>(mundo: T, h: Historial): T {
  return { ...mundo, historiales: { ...(mundo.historiales ?? {}), [h.personaId]: h } };
}

const ETIQUETA = /^[\p{L}\p{N}][\p{L}\p{N}\-_. ]*$/u;

function sumar(tabla: Readonly<Record<string, number>>, clave: string, tope: number): Record<string, number> {
  const t: Record<string, number> = { ...tabla };
  if (!(clave in t) && Object.keys(t).length >= tope) {
    // Sale el de menos hechos (si empatan, el de clave menor): determinístico.
    const [menor] = Object.entries(t).sort((a, b) => a[1] - b[1] || a[0].localeCompare(b[0]));
    if (menor) delete t[menor[0]];
  }
  t[clave] = (t[clave] ?? 0) + 1;
  return t;
}

export function anotarHecho(h: Historial, hecho: Hecho): Historial {
  if (!(CLASES_DE_HECHO as readonly string[]).includes(hecho.clase)) throw new HechoInvalido('La clase del hecho no existe.');
  if (!Number.isFinite(hecho.enMs)) throw new HechoInvalido('Al hecho le falta la fecha.');
  if (hecho.area.length > MAX_LARGO_DE_ETIQUETA || !ETIQUETA.test(hecho.area)) throw new HechoInvalido('El área del hecho no es válida.');
  const sujeto = hecho.sujeto?.trim();
  if (sujeto !== undefined && sujeto !== '' && (sujeto.length > MAX_LARGO_DE_ETIQUETA || sujeto.includes('|'))) throw new HechoInvalido('El sujeto del hecho no es válido.');
  const base = `${hecho.clase}|${hecho.area}`;
  return {
    ...h,
    personaId: h.personaId,
    ...(h.desdeMs === undefined ? { desdeMs: hecho.enMs } : {}),
    totales: sumar(h.totales, base, MAX_TOTALES),
    porSujeto: sujeto ? sumar(h.porSujeto, `${base}|${sujeto}`, MAX_POR_SUJETO) : h.porSujeto,
    recientes: [...h.recientes, { enMs: hecho.enMs, clase: hecho.clase, area: hecho.area, ...(sujeto ? { sujeto } : {}) }].slice(-MAX_RECIENTES),
  };
}

export const contadorDe = (h: Historial, clase: ClaseDeHecho, area: string, sujeto?: string): number =>
  (sujeto ? h.porSujeto[`${clase}|${area}|${sujeto}`] : h.totales[`${clase}|${area}`]) ?? 0;

/** Los hechos que la lectura todavía no vio. */
export const hechosSinLeer = (h: Historial): readonly Hecho[] => h.recientes.filter((x) => x.enMs > (h.leidoHastaMs ?? -Infinity));

/** ¿Toca leer? Pura: mira solo el historial y la hora. */
export function lecturaDebida(h: Historial, ahoraMs: number): boolean {
  const nuevos = hechosSinLeer(h);
  if (nuevos.length < LECTURA_MIN_HECHOS) return false;
  const desde = h.leidaEnMs ?? h.desdeMs ?? nuevos[0]!.enMs;
  return ahoraMs - desde >= LECTURA_CADA_MS;
}

/** Cierra una lectura: avanza la marca y descarta los hechos leídos. Los contadores no se tocan. Nunca retrocede. */
export function cerrarLectura(h: Historial, hastaMs: number, ahoraMs: number): Historial {
  const marca = Math.max(hastaMs, h.leidoHastaMs ?? -Infinity);
  return { ...h, leidoHastaMs: marca, leidaEnMs: Math.max(ahoraMs, h.leidaEnMs ?? -Infinity), recientes: h.recientes.filter((x) => x.enMs > marca) };
}
