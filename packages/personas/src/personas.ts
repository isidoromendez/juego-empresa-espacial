/**
 * Personas: rasgos, defectos ocultos, relación con el dueño, decisión por
 * defecto según la personalidad y matrículas.
 *
 * Los números son internos del motor: nunca llegan a la interfaz ni a la IA
 * (decidido el 03/12). Para mostrarlos hay que pasarlos a palabras con
 * `describirRelacion`. Funciones puras; el azar entra por parámetro.
 */
import { type EstadoAzar, enteroEntre, siguiente } from '@light-delay/comun';

/** Rasgos de personalidad, de 0 a 1 (propuesta de catálogo: 4 rasgos). */
export interface Rasgos {
  /** Prefiere lo seguro a lo arriesgado. */
  readonly cautela: number;
  /** Quiere crecer y ganar más. */
  readonly ambicion: number;
  /** Le importa cómo la pasa la gente. */
  readonly empatia: number;
  /** Cuida la plata y respeta las reglas. */
  readonly disciplina: number;
}

/** Catálogo cerrado de defectos ocultos (propuesta). */
export const DEFECTOS = [
  'temerario',
  'rencoroso',
  'desorganizado',
  'vanidoso',
  'mentiroso-leve',
  'impuntual',
] as const;
export type Defecto = (typeof DEFECTOS)[number];

export interface Relacion {
  /** De −1 (desconfía) a 1 (confía del todo). */
  readonly confianza: number;
  /** De 0 a 1. */
  readonly lealtad: number;
  /** De 0 a 1: fricciones acumuladas. */
  readonly roces: number;
}

const acotar = (x: number, min: number, max: number) => Math.min(max, Math.max(min, x));
const redondear = (x: number) => Math.round(x * 1000) / 1000;

export const RELACION_INICIAL: Relacion = { confianza: 0, lealtad: 0.3, roces: 0 };

/** Cuánto puede mover una sola interacción cada valor de la relación (guarda contra la IA). */
export const AJUSTE_MAXIMO_DE_RELACION = 0.1;

/** Aplica un ajuste a la relación, acotado: ninguna interacción mueve más de ±0,1 por valor. */
export function ajustarRelacion(r: Relacion, ajuste: Partial<Relacion>): Relacion {
  const paso = (d: number | undefined) => acotar(d ?? 0, -AJUSTE_MAXIMO_DE_RELACION, AJUSTE_MAXIMO_DE_RELACION);
  return {
    confianza: redondear(acotar(r.confianza + paso(ajuste.confianza), -1, 1)),
    lealtad: redondear(acotar(r.lealtad + paso(ajuste.lealtad), 0, 1)),
    roces: redondear(acotar(r.roces + paso(ajuste.roces), 0, 1)),
  };
}

/** La relación en palabras: lo único que se le muestra al jugador o a la IA. */
export function describirRelacion(r: Relacion): readonly string[] {
  const frases: string[] = [];
  if (r.confianza <= -0.6) frases.push('desconfía de vos');
  else if (r.confianza <= -0.2) frases.push('tiene sus dudas sobre vos');
  else if (r.confianza >= 0.6) frases.push('confía en vos');
  else if (r.confianza >= 0.2) frases.push('te tiene confianza');
  else frases.push('todavía no te conoce bien');
  if (r.lealtad >= 0.7) frases.push('se siente parte de la empresa');
  else if (r.lealtad <= 0.15) frases.push('podría irse si le sale algo mejor');
  if (r.roces >= 0.6) frases.push('hay roces que no se resolvieron');
  else if (r.roces >= 0.3) frases.push('quedó algo tenso entre ustedes');
  return frases;
}

/** Sortea rasgos (cada uno entre 0 y 1, con 3 decimales). */
export function generarRasgos(azar: EstadoAzar): { readonly rasgos: Rasgos; readonly azar: EstadoAzar } {
  const a = siguiente(azar);
  const b = siguiente(a.azar);
  const c = siguiente(b.azar);
  const d = siguiente(c.azar);
  return {
    rasgos: {
      cautela: redondear(a.valor),
      ambicion: redondear(b.valor),
      empatia: redondear(c.valor),
      disciplina: redondear(d.valor),
    },
    azar: d.azar,
  };
}

/** Sortea 0, 1 o 2 defectos ocultos distintos (35 % / 50 % / 15 %). */
export function generarDefectos(azar: EstadoAzar): { readonly defectos: readonly Defecto[]; readonly azar: EstadoAzar } {
  const tirada = siguiente(azar);
  const cuantos = tirada.valor < 0.35 ? 0 : tirada.valor < 0.85 ? 1 : 2;
  let actual = tirada.azar;
  const disponibles = [...DEFECTOS];
  const elegidos: Defecto[] = [];
  for (let i = 0; i < cuantos; i++) {
    const s = enteroEntre(actual, 0, disponibles.length - 1);
    elegidos.push(disponibles.splice(s.valor, 1)[0]!);
    actual = s.azar;
  }
  return { defectos: elegidos, azar: actual };
}

/** Una salida posible de una decisión, descrita por lo que importa para decidir (todo de 0 a 1). */
export interface Opcion {
  readonly id: string;
  readonly riesgo: number;
  readonly costo: number;
  readonly ganancia: number;
  /** Qué tan bien le cae a la gente (equipo, clientes). */
  readonly cuidado: number;
}

/** Los defectos corren un poco los rasgos con los que decide la persona. */
function rasgosEfectivos(r: Rasgos, defectos: readonly Defecto[]): Rasgos {
  let cautela = r.cautela;
  let disciplina = r.disciplina;
  let empatia = r.empatia;
  if (defectos.includes('temerario')) cautela -= 0.3;
  if (defectos.includes('desorganizado')) disciplina -= 0.2;
  if (defectos.includes('rencoroso')) empatia -= 0.1;
  return { ...r, cautela: acotar(cautela, 0, 1), disciplina: acotar(disciplina, 0, 1), empatia: acotar(empatia, 0, 1) };
}

/**
 * Qué elegiría esta persona si el dueño no decide ("si no decidís, tu gente
 * decide por vos según su personalidad", 03/12). Determinístico; en empate
 * gana la primera opción de la lista.
 */
export function decisionPorDefecto(rasgos: Rasgos, opciones: readonly Opcion[], defectos: readonly Defecto[] = []): string {
  if (opciones.length === 0) throw new RangeError('Hace falta al menos una opción');
  const r = rasgosEfectivos(rasgos, defectos);
  let mejor = opciones[0]!;
  let mejorPuntaje = Number.NEGATIVE_INFINITY;
  for (const o of opciones) {
    // La cautela castiga el riesgo; la falta de cautela lo premia un poco.
    const puntaje =
      r.ambicion * o.ganancia + r.empatia * o.cuidado - r.disciplina * o.costo + (0.5 - r.cautela) * 2 * o.riesgo;
    if (puntaje > mejorPuntaje) {
      mejor = o;
      mejorPuntaje = puntaje;
    }
  }
  return mejor.id;
}

export interface Matricula {
  readonly matricula: string;
  /** Contador del mundo ya avanzado: guardarlo. */
  readonly contador: number;
}

/**
 * Matrícula con formato registro–tipo–número (por ejemplo LN-CG-0204). El
 * número viene de un contador único por mundo, así nunca se repite ni la
 * inventa la IA. Registro y tipo son dos letras mayúsculas.
 */
export function siguienteMatricula(contador: number, registro: string, tipo: string): Matricula {
  if (!/^[A-Z]{2}$/.test(registro) || !/^[A-Z]{2}$/.test(tipo)) {
    throw new RangeError('El registro y el tipo son dos letras mayúsculas');
  }
  if (!Number.isInteger(contador) || contador < 0) throw new RangeError('El contador debe ser un entero de 0 o más');
  const numero = contador + 1;
  if (numero > 9999) throw new RangeError('Se agotaron los números de matrícula del mundo (máximo 9999)');
  return { matricula: `${registro}-${tipo}-${String(numero).padStart(4, '0')}`, contador: numero };
}
