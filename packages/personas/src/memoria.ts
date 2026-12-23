/**
 * Memoria de un miembro del equipo (propuesta, docs/decisiones.md, "Cómo deciden los miembros"):
 * el objeto de configuración persistente donde se guardan, como datos, lo que el dueño le fue diciendo
 * y lo que el miembro fue concluyendo. Nada es fijo: todo se puede agregar, corregir o vencer.
 *
 * Cinco clases de dato (la quinta, `interes`, es de la bandeja de eventos: ver `intereses.ts`; arriba, las tres primeras y la costumbre):
 * - `criterio`: algo que el dueño dijo y el miembro aplica ("los pedidos chicos aceptalos vos").
 * - `recuerdo`: algo que el motor no puede aplicar como condición ("fijate con este cliente, me falló
 *   una vez"). La IA lo sopesa una vez y deja una `postura` que dura hasta que pase algo nuevo.
 * - `costumbre`: cómo trabaja el miembro (cada cuánto reporta, qué tan largo, con qué forma).
 *
 * Cada dato guarda el texto original (lo que lee la IA), de dónde salió, desde cuándo vale y si vence.
 * `estructura` es lo que el motor entiende; su vocabulario se define a medida que el motor lo use
 * (hoy está abierto). Estas memorias no se muestran en la app: el dueño las descubre por cómo se
 * comporta el miembro. Funciones puras: nada de reloj ni azar globales.
 */
import { MAX_DATOS_POR_MIEMBRO, MAX_LARGO_DEL_TEXTO, MAX_CLAVES_DE_ESTRUCTURA } from '@light-delay/contrato';
export { MAX_DATOS_POR_MIEMBRO, MAX_LARGO_DEL_TEXTO, MAX_CLAVES_DE_ESTRUCTURA };
export type ClaseDeDato = 'criterio' | 'recuerdo' | 'postura' | 'costumbre' | 'interes';

/** De dónde salió el dato (para resolver choques: lo último que dijo el dueño manda). */
export type OrigenDeDato = 'dueno-en-chat' | 'lineamiento' | 'miembro' | 'por-defecto';

export type ValorEstructurado = string | number | boolean;

export interface DatoDeMemoria {
  readonly id: string;
  readonly clase: ClaseDeDato;
  /** Las palabras del dato, tal como se dijeron o se concluyeron. Es lo que lee la IA. */
  readonly texto: string;
  /** Lo que el motor puede leer, si se pudo volver concreto (monto, cliente, ruta…). Ausente = solo texto. */
  readonly estructura?: Readonly<Record<string, ValorEstructurado>>;
  readonly origen: OrigenDeDato;
  readonly desdeMs: number;
  /** Si vence, hasta cuándo vale. Ausente = no vence. */
  readonly venceMs?: number;
}

export interface MemoriaDeMiembro {
  readonly personaId: string;
  readonly datos: readonly DatoDeMemoria[];
}


export class MemoriaInvalida extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'MemoriaInvalida';
  }
}

/** Lo que tiene que tener un mundo para guardar memorias (así este módulo no depende de `nucleo.ts`). */
export interface ConMemorias {
  readonly memorias?: Readonly<Record<string, MemoriaDeMiembro>>;
}

/** Las memorias del mundo (ausentes en los mundos anteriores: se leen como vacías). */
export const memoriasDe = (mundo: ConMemorias): Readonly<Record<string, MemoriaDeMiembro>> => mundo.memorias ?? {};

export const memoriaDe = (mundo: ConMemorias, personaId: string): MemoriaDeMiembro => memoriasDe(mundo)[personaId] ?? { personaId, datos: [] };

export const estaVigente = (d: DatoDeMemoria, ahoraMs: number): boolean => d.desdeMs <= ahoraMs && (d.venceMs === undefined || ahoraMs < d.venceMs);

/** Los datos que valen ahora, del más viejo al más nuevo. */
export const vigentes = (m: MemoriaDeMiembro, ahoraMs: number, clase?: ClaseDeDato): readonly DatoDeMemoria[] =>
  m.datos.filter((d) => estaVigente(d, ahoraMs) && (clase === undefined || d.clase === clase));

function validar(d: DatoDeMemoria): void {
  if (!d.id.trim()) throw new MemoriaInvalida('El dato necesita un id.');
  if (!d.texto.trim()) throw new MemoriaInvalida('El dato no puede estar vacío.');
  if (d.texto.length > MAX_LARGO_DEL_TEXTO) throw new MemoriaInvalida(`El texto no puede pasar de ${MAX_LARGO_DEL_TEXTO} caracteres.`);
  if (d.venceMs !== undefined && d.venceMs <= d.desdeMs) throw new MemoriaInvalida('El dato vence antes de empezar a valer.');
  const claves = d.estructura ? Object.keys(d.estructura) : [];
  if (claves.length > MAX_CLAVES_DE_ESTRUCTURA) throw new MemoriaInvalida(`La estructura no puede tener más de ${MAX_CLAVES_DE_ESTRUCTURA} claves.`);
}

/**
 * Agrega un dato. Si ya hay uno con ese id, lo reemplaza (así se corrige). Si la memoria está llena,
 * primero se descartan los vencidos y después el dato más viejo que no sea un criterio (los criterios
 * son lo que dijo el dueño, y los intereses de área vienen con el rol: se pierden al final). Si todo son criterios, se descarta el más viejo.
 */
export function agregarDato(m: MemoriaDeMiembro, dato: DatoDeMemoria, ahoraMs: number): MemoriaDeMiembro {
  validar(dato);
  let datos = [...m.datos.filter((d) => d.id !== dato.id), dato];
  if (datos.length > MAX_DATOS_POR_MIEMBRO) datos = datos.filter((d) => d.id === dato.id || d.venceMs === undefined || ahoraMs < d.venceMs);
  while (datos.length > MAX_DATOS_POR_MIEMBRO) {
    const candidatos = datos.filter((d) => d.id !== dato.id);
    const sinCriterios = candidatos.filter((d) => d.clase !== 'criterio' && !(d.clase === 'interes' && d.estructura?.['clase'] === 'area')); // lo que dijo el dueño y lo que viene con el rol no se pierde antes que lo demás
    const [fuera] = [...(sinCriterios.length ? sinCriterios : candidatos)].sort((a, b) => a.desdeMs - b.desdeMs);
    datos = datos.filter((d) => d !== fuera);
  }
  return { ...m, datos };
}

/** Saca un dato (cuando el dueño lo revoca hablando con el miembro). */
export const quitarDato = (m: MemoriaDeMiembro, id: string): MemoriaDeMiembro => ({ ...m, datos: m.datos.filter((d) => d.id !== id) });

/** Guarda la memoria de un miembro en el mundo. */
export const conMemoria = <M extends ConMemorias>(mundo: M, memoria: MemoriaDeMiembro): M => ({ ...mundo, memorias: { ...memoriasDe(mundo), [memoria.personaId]: memoria } });

const PESO_DEL_ORIGEN: Readonly<Record<OrigenDeDato, number>> = { 'dueno-en-chat': 3, lineamiento: 2, miembro: 1, 'por-defecto': 0 };

/**
 * Ordena los datos vigentes para resolver choques (propuesta): primero lo último que dijo el dueño en un chat,
 * después un lineamiento de la empresa, después lo que concluyó el miembro y al final lo que viene por defecto.
 * Dentro del mismo origen, el más nuevo primero.
 */
export const porPrecedencia = (datos: readonly DatoDeMemoria[]): readonly DatoDeMemoria[] =>
  [...datos].sort((a, b) => PESO_DEL_ORIGEN[b.origen] - PESO_DEL_ORIGEN[a.origen] || b.desdeMs - a.desdeMs);
