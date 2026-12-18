/**
 * Posturas (paso 7; **propuesta**, docs/decisiones.md, "Posturas, historial y lectura"). Una postura es lo que un
 * miembro concluyó después de pensar un recuerdo o su historial: "con este cliente, consultame siempre". Es un
 * dato de su memoria (clase `postura`) con la forma de siempre —a qué se aplica, qué cambia, de dónde salió y
 * hasta cuándo vale— y se lee con un **intérprete genérico**.
 *
 * Una **familia** (pedidos, y mañana comunicación, riesgo, gente…) no es código: es una definición en datos que
 * dice qué condiciones se pueden mirar y qué acciones se pueden cambiar, siempre dentro de un catálogo cerrado
 * (operadores `igual`, `desde`, `hasta`; acciones `opcion` y `numero`). Sumar una familia es sumar su
 * definición y el lugar donde el motor arma el contexto y usa los efectos. Una pieza nueva del catálogo solo
 * entra si sirve para varias familias.
 *
 * Una postura nunca puede mover plata por encima de un límite duro, ni escalar a emergencia. Funciones puras.
 */
import { type DatoDeMemoria, type MemoriaDeMiembro, MAX_LARGO_DEL_TEXTO, estaVigente } from './memoria.js';

export type Contexto = Readonly<Record<string, string | number>>;

export interface DefinicionDeCondicion {
  /** Qué campo del contexto mira. */
  readonly campo: string;
  readonly operador: 'igual' | 'desde' | 'hasta';
}

export type DefinicionDeAccion =
  /** `opciones` va de la más prudente a la menos prudente (es lo que desempata). */
  | { readonly tipo: 'opcion'; readonly opciones: readonly string[] }
  | { readonly tipo: 'numero'; readonly min: number; readonly max: number; readonly prudente: 'menor' | 'mayor' };

export interface DefinicionDeFamilia {
  /** Clave de la estructura → condición que evalúa. */
  readonly condiciones: Readonly<Record<string, DefinicionDeCondicion>>;
  /** Clave de la estructura → acción que puede cambiar. */
  readonly acciones: Readonly<Record<string, DefinicionDeAccion>>;
}

/** (propuesta) Lo más que puede valer un umbral de monto puesto por una postura: nunca más que esto, diga lo que diga la IA. */
export const LIMITE_DURO_DE_UMBRAL = 100_000;
/** (propuesta) Topes para que la memoria no se llene de posturas y el catálogo no se multiplique. */
export const MAX_POSTURAS_POR_MIEMBRO = 12;
export const MAX_FAMILIAS = 8;
export const VIGENCIA_POR_DEFECTO_MS = 30 * 24 * 3_600_000;
export const VIGENCIA_MAXIMA_MS = 90 * 24 * 3_600_000;

export const FAMILIAS: Readonly<Record<string, DefinicionDeFamilia>> = {
  /** Decisiones sobre pedidos que llegan: aceptar solo o consultar. */
  pedidos: {
    condiciones: {
      'cuando.cliente': { campo: 'cliente', operador: 'igual' },
      'cuando.ruta': { campo: 'ruta', operador: 'igual' },
      'cuando.pagoDesde': { campo: 'pago', operador: 'desde' },
      'cuando.pagoHasta': { campo: 'pago', operador: 'hasta' },
    },
    acciones: {
      'hace.nivel': { tipo: 'opcion', opciones: ['consultar', 'aceptar-solo'] },
      'hace.umbral': { tipo: 'numero', min: 1, max: LIMITE_DURO_DE_UMBRAL, prudente: 'menor' },
      'hace.prioridad': { tipo: 'opcion', opciones: ['urgente', 'decision', 'informativo'] },
    },
  },
};

export const CLAVE_DE_FAMILIA = 'familia';

/** Lo que cambió una postura, por clave de acción. */
export type Efectos = Readonly<Record<string, string | number>>;

const esNumero = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);

/** Por qué una estructura no es una postura válida de su familia, o `null` si lo es. */
export function errorDePostura(estructura: Readonly<Record<string, string | number | boolean>>): string | null {
  const familia = estructura[CLAVE_DE_FAMILIA];
  const def = typeof familia === 'string' ? FAMILIAS[familia] : undefined;
  if (!def) return 'Esa familia de posturas no existe.';
  let acciones = 0;
  for (const [clave, valor] of Object.entries(estructura)) {
    if (clave === CLAVE_DE_FAMILIA) continue;
    const cond = def.condiciones[clave];
    const acc = def.acciones[clave];
    if (cond) {
      if (cond.operador === 'igual' ? typeof valor !== 'string' || valor.trim() === '' || valor.length > 40 : !esNumero(valor) || valor < 0) return `La condición ${clave} no es válida.`;
    } else if (acc) {
      acciones++;
      if (acc.tipo === 'opcion' ? typeof valor !== 'string' || !acc.opciones.includes(valor) : !esNumero(valor) || valor < acc.min || valor > acc.max) return `La acción ${clave} no es válida.`;
    } else return `No existe la clave ${clave} en la familia ${String(familia)}.`;
  }
  if (acciones === 0) return 'Una postura tiene que cambiar algo.';
  return null;
}

/** El id de una postura sale de a qué se aplica: decir lo mismo de nuevo la reemplaza (así se corrige). */
export function idDePostura(estructura: Readonly<Record<string, string | number | boolean>>): string {
  const def = FAMILIAS[String(estructura[CLAVE_DE_FAMILIA])];
  const condiciones = Object.keys(estructura)
    .filter((k) => def?.condiciones[k] !== undefined)
    .sort()
    .map((k) => `${k}=${String(estructura[k])}`);
  return `postura-${String(estructura[CLAVE_DE_FAMILIA])}${condiciones.length ? `-${condiciones.join('+')}` : ''}`;
}

/** Arma el dato de memoria de una postura, o dice por qué no se puede. La vigencia se acota (por defecto 30 días, máximo 90). */
export function datoDePostura(
  estructura: Readonly<Record<string, string | number | boolean>>,
  texto: string,
  ahoraMs: number,
  vigenciaMs: number = VIGENCIA_POR_DEFECTO_MS,
): DatoDeMemoria | string {
  const error = errorDePostura(estructura);
  if (error) return error;
  const t = texto.trim();
  if (!t) return 'Falta el texto de la postura.';
  const vigencia = Math.min(VIGENCIA_MAXIMA_MS, Math.max(3_600_000, Number.isFinite(vigenciaMs) ? vigenciaMs : VIGENCIA_POR_DEFECTO_MS));
  return { id: idDePostura(estructura), clase: 'postura', texto: t.slice(0, MAX_LARGO_DEL_TEXTO), estructura, origen: 'miembro', desdeMs: ahoraMs, venceMs: ahoraMs + vigencia };
}

function cumple(def: DefinicionDeFamilia, estructura: Readonly<Record<string, string | number | boolean>>, contexto: Contexto): { readonly cumple: boolean; readonly especificidad: number } {
  let especificidad = 0;
  for (const [clave, cond] of Object.entries(def.condiciones)) {
    const pedido = estructura[clave];
    if (pedido === undefined) continue;
    especificidad++;
    const real = contexto[cond.campo];
    if (real === undefined) return { cumple: false, especificidad };
    if (cond.operador === 'igual' ? real !== pedido : !esNumero(real) || !esNumero(pedido) || (cond.operador === 'desde' ? real < pedido : real > pedido)) return { cumple: false, especificidad };
  }
  return { cumple: true, especificidad };
}

/**
 * Los efectos de las posturas vigentes de una familia para un caso. Gana la postura más específica (la que
 * mira más condiciones); si empatan, la más prudente según la definición de cada acción. Las acciones que no
 * toca ninguna postura no aparecen.
 */
export function efectosDePosturas(memoria: MemoriaDeMiembro, familia: string, contexto: Contexto, ahoraMs: number): Efectos {
  const def = FAMILIAS[familia];
  if (!def) return {};
  const aplicables = memoria.datos
    .filter((d) => d.clase === 'postura' && estaVigente(d, ahoraMs) && d.estructura?.[CLAVE_DE_FAMILIA] === familia && errorDePostura(d.estructura) === null)
    .map((d) => ({ estructura: d.estructura!, ...cumple(def, d.estructura!, contexto) }))
    .filter((x) => x.cumple);
  const efectos: Record<string, string | number> = {};
  for (const [clave, acc] of Object.entries(def.acciones)) {
    const conAccion = aplicables.filter((x) => x.estructura[clave] !== undefined);
    if (conAccion.length === 0) continue;
    const mejor = Math.max(...conAccion.map((x) => x.especificidad));
    const valores = conAccion.filter((x) => x.especificidad === mejor).map((x) => x.estructura[clave] as string | number);
    efectos[clave] =
      acc.tipo === 'opcion'
        ? (valores as string[]).sort((a, b) => acc.opciones.indexOf(a) - acc.opciones.indexOf(b))[0]!
        : (valores as number[]).sort((a, b) => (acc.prudente === 'menor' ? a - b : b - a))[0]!;
  }
  return efectos;
}
