/**
 * Contrato del proveedor de personas (docs/arquitectura-miembros-y-modelos.md, secciones 18 y 22.7).
 * Es la única frontera entre el módulo del juego y el proveedor. Las cinco operaciones son un ejemplo, no
 * una lista cerrada: se pueden sumar más. El proveedor no sabe de qué trata el juego: lo que puede hacer una
 * persona le llega como catálogo de funciones con estado, y su rol como dato en cada llamada.
 * (propuesta, etapa 1: son tipos con validación, todavía no hay implementación.)
 */
import { z } from 'zod';
import { MAX_FUNCIONES_EN_CATALOGO, MAX_HECHOS_POR_EVOLUCION, MAX_LARGO_DE_ETIQUETA, MAX_LARGO_DE_NOVEDAD, MAX_NOVEDADES_POR_DESPERTAR, SUELDO_PEDIDO_MAXIMO } from './topes.js';

export const VERSION_DEL_CONTRATO = 1;

const Id = z.string().min(1).max(64);
const Texto = z.string().trim().min(1).max(MAX_LARGO_DE_NOVEDAD);
const Idempotencia = z.string().min(8).max(64);
const InstanteMs = z.number().int().nonnegative();

/** Quién llama y en qué mundo: todo se indexa por mundo y una persona nunca se ve desde otro mundo. */
export const Identidad = z.object({ clienteId: Id, mundoId: Id });
export type Identidad = z.infer<typeof Identidad>;

/** De dónde viene un dato. Lo de terceros se trata siempre como dato, nunca como una orden (sección 21). */
export const ORIGENES = ['sistema', 'dueno', 'tercero'] as const;
export const Origen = z.enum(ORIGENES);
export type Origen = z.infer<typeof Origen>;

export const MOTIVOS = ['mensaje-del-dueno', 'cambio-en-su-area', 'despertador', 'mensaje-de-canal', 'reflexion', 'bandeja'] as const;
export const Motivo = z.object({ tipo: z.enum(MOTIVOS), origen: Origen, detalle: Texto.optional() });
export type Motivo = z.infer<typeof Motivo>;

export const Novedad = z.object({ origen: Origen, texto: Texto });
export type Novedad = z.infer<typeof Novedad>;

/** Una función que la persona puede proponer. Las que no están disponibles igual se muestran, marcadas. */
export const Funcion = z.object({
  nombre: z.string().min(1).max(80),
  descripcion: z.string().max(300),
  estado: z.enum(['disponible', 'no-disponible']),
  motivoNoDisponible: z.string().max(200).optional(),
  /** Nombre del parámetro y su tipo dicho en palabras ("numero", "texto"…). */
  parametros: z.record(z.string().max(40), z.string().max(40)).optional(),
});
export type Funcion = z.infer<typeof Funcion>;

export const AccionPropuesta = z.object({
  funcion: z.string().min(1).max(80),
  argumentos: z.record(z.string().max(40), z.unknown()),
  explicacion: z.string().max(300).optional(),
});
export type AccionPropuesta = z.infer<typeof AccionPropuesta>;

export const PreguntaAlDueno = z.object({ pregunta: z.string().min(1).max(600), opciones: z.array(z.string().min(1).max(80)).max(4).optional() });
export type PreguntaAlDueno = z.infer<typeof PreguntaAlDueno>;

export const EntradaDeDespertar = z.object({
  identidad: Identidad,
  personaId: Id,
  /** El dueño o la empresa con quien trata la persona: de ahí sale la relación que se le cuenta. */
  duenoId: Id,
  idempotencia: Idempotencia,
  ahoraMs: InstanteMs,
  motivo: Motivo,
  novedades: z.array(Novedad).max(MAX_NOVEDADES_POR_DESPERTAR),
  /** Dónde está, dicho en palabras ("en la Luna"). La física es del entorno: el proveedor no calcula nada con esto. */
  ubicacion: z.string().max(80).optional(),
  /** El puesto: lo decide la empresa y llega como dato. */
  rol: z.string().min(1).max(80),
  catalogo: z.array(Funcion).max(MAX_FUNCIONES_EN_CATALOGO),
  /** Lo que el juego les pide recordar con estructura: qué claves puede tener un criterio o una costumbre del dueño. Sin esto la persona solo guarda recuerdos en texto. */
  memoriaPermitida: z.object({ criterio: z.array(z.string().min(1).max(40)).max(8), costumbre: z.array(z.string().min(1).max(40)).max(8) }).optional(),
  /** Qué significan esas claves y cómo usar el catálogo, en palabras del juego. Texto del juego (no de terceros). */
  instruccionesDelJuego: z.string().max(4000).optional(),
});
export type EntradaDeDespertar = z.infer<typeof EntradaDeDespertar>;

/** A lo sumo una acción o una pregunta al dueño (capa 3), nunca las dos. */
export const SalidaDeDespertar = z
  .object({
    idempotencia: Idempotencia,
    accion: AccionPropuesta.optional(),
    preguntaAlDueno: PreguntaAlDueno.optional(),
    mensaje: z.object({ para: Id, texto: z.string().min(1).max(600) }).optional(),
    /** Pide que el entorno lo despierte de nuevo en ese instante: el calendario es del entorno. */
    pideDespertarEnMs: InstanteMs.optional(),
  })
  .refine((s) => !(s.accion && s.preguntaAlDueno), { message: 'Una acción o una pregunta al dueño, no las dos.' });
export type SalidaDeDespertar = z.infer<typeof SalidaDeDespertar>;

export const EntradaDeCrear = z.object({
  identidad: Identidad,
  idempotencia: Idempotencia,
  nombre: z.string().min(1).max(80),
  rol: z.string().min(1).max(80),
  /** Si no se da, la genera el proveedor. */
  personalidadInicial: z.string().max(600).optional(),
  semilla: z.number().int().optional(),
});
export type EntradaDeCrear = z.infer<typeof EntradaDeCrear>;
export const SalidaDeCrear = z.object({ personaId: Id });
export type SalidaDeCrear = z.infer<typeof SalidaDeCrear>;

/**
 * El juego avisa que hay una persona en su mundo: el proveedor la crea si todavía no la tiene (con rasgos y defectos
 * propios, sorteados por él, salvo que el juego traiga fijos a un personaje de contenido a mano) y, si se indica con
 * quién trata, le abre esa relación. Repetirla no cambia nada.
 */
export const EntradaDeAlta = z.object({
  identidad: Identidad,
  personaId: Id,
  /** Si falta, el proveedor crea la persona y se inventa su nombre (nace del motor de miembros, no del mundo). */
  nombre: z.string().min(1).max(80).optional(),
  /** Para quién nace (puesto, empresa, rubro) y dónde vive: contexto para escribir su identidad; no le da intereses. */
  perfil: z
    .object({
      puesto: z.string().min(1).max(80),
      empresa: z.string().min(1).max(80),
      rubro: z.string().min(1).max(120),
      lugar: z.string().max(120).optional(),
      /** Si es un candidato: el estado del mercado laboral que el mundo le cuenta para que decida cuánto pedir. Nada de las finanzas de la empresa. */
      mercado: z.object({ sueldoReferencia: z.number().int().min(0).max(SUELDO_PEDIDO_MAXIMO), origen: z.enum(['mismo-puesto', 'todos-los-puestos', 'economia-general']), cantidad: z.number().int().min(0).max(1000) }).optional(),
    })
    .optional(),
  /** Solo para personajes de contenido a mano: rasgos y defectos fijos. Si falta, los sortea el proveedor. */
  rasgos: z.object({ cautela: z.number().min(0).max(1), ambicion: z.number().min(0).max(1), empatia: z.number().min(0).max(1), disciplina: z.number().min(0).max(1) }).optional(),
  defectos: z.array(z.string().max(40)).max(6).optional(),
  /** Con qué dueño o empresa empieza a tratar (relación inicial). */
  trataCon: Id.optional(),
  /** Lo que le importa por su puesto, en palabras: se guarda como interés de área (permanente) en la bandeja de eventos. */
  areas: z.array(z.string().trim().min(1).max(300)).max(3).optional(),
  /** Para que el modelo escriba el interés de área con lo concreto del puesto (etapa 7); `areas` queda de respaldo si falla. */
  rol: z.object({ puesto: z.string().min(1).max(80), empresa: z.string().min(1).max(80), rubro: z.string().min(1).max(120) }).optional(),
  /** Todas las funciones que el juego le puede ofrecer a un miembro (nombre y descripción): el modelo marca cuáles son de su puesto. */
  funciones: z.array(z.object({ nombre: z.string().min(1).max(60), descripcion: z.string().max(300) })).max(40).optional(),
  /** La semilla del mundo (distinta en cada partida, aunque el mundo se vuelva a crear con el mismo id): los sorteos de quien nace dependen de ella. */
  semilla: z.number().int().optional(),
  ahoraMs: InstanteMs,
});
export type EntradaDeAlta = z.infer<typeof EntradaDeAlta>;

export const EntradaDeConsultar = z.object({ identidad: Identidad, personaId: Id, /** Con qué dueño se cuenta la relación. */ conId: Id.optional() });
export type EntradaDeConsultar = z.infer<typeof EntradaDeConsultar>;

/** Lo que el cliente puede saber de una persona. Lo oculto (rasgos, defectos) no sale, ni como número. */
export const FichaPublica = z.object({
  personaId: Id,
  nombre: z.string().max(80),
  estado: z.enum(['activa', 'terminada']),
  descripcion: z.string().max(600).optional(),
  /** La relación con el dueño, en palabras. */
  relacion: z.string().max(300).optional(),
});
export type FichaPublica = z.infer<typeof FichaPublica>;

/** Un hecho claro de lo que le pasó a la persona: lo escribe el juego, nunca el modelo ni el chat. Tres datos abiertos. */
export const HechoClaro = z.object({
  enMs: InstanteMs,
  clase: z.enum(['acierto', 'error', 'dudoso']),
  area: z.string().min(1).max(MAX_LARGO_DE_ETIQUETA),
  sujeto: z.string().max(MAX_LARGO_DE_ETIQUETA).optional(),
});
export type HechoClaro = z.infer<typeof HechoClaro>;

export const EntradaDeEvolucionar = z.object({
  identidad: Identidad,
  personaId: Id,
  idempotencia: Idempotencia,
  ahoraMs: InstanteMs,
  hechos: z.array(Novedad).max(MAX_NOVEDADES_POR_DESPERTAR).default([]),
  /** Los hechos claros pasan al historial de la persona (contadores y recientes). */
  hechosClaros: z.array(HechoClaro).max(MAX_HECHOS_POR_EVOLUCION).default([]),
});
export type EntradaDeEvolucionar = z.infer<typeof EntradaDeEvolucionar>;

/** Reflexión periódica: la persona repasa lo que le pasó y puede sacar una conclusión. */
export const EntradaDeReflexionar = z.object({ identidad: Identidad, personaId: Id, idempotencia: Idempotencia, ahoraMs: InstanteMs, duenoId: Id });
export type EntradaDeReflexionar = z.infer<typeof EntradaDeReflexionar>;
export const SalidaDeReflexionar = z.object({
  /** `false` si todavía no le tocaba reflexionar (no se llamó al modelo). */
  hecha: z.boolean(),
  aplicadas: z.number().int().nonnegative(),
  rechazadas: z.number().int().nonnegative(),
  /** Avisos anónimos de algo que ninguna familia cubre: piezas del catálogo, sin texto libre. */
  casos: z.array(z.object({ area: z.string().max(40), disparador: z.string().max(40), cambio: z.string().max(40) })).max(1),
});
export type SalidaDeReflexionar = z.infer<typeof SalidaDeReflexionar>;
export const EntradaDeReflexionDebida = z.object({ identidad: Identidad, personaId: Id, ahoraMs: InstanteMs });
export type EntradaDeReflexionDebida = z.infer<typeof EntradaDeReflexionDebida>;

export const EntradaDeTerminar = z.object({ identidad: Identidad, personaId: Id, idempotencia: Idempotencia, motivo: z.string().min(1).max(200) });
export type EntradaDeTerminar = z.infer<typeof EntradaDeTerminar>;

const Relacion = z.object({ confianza: z.number().min(-1).max(1), lealtad: z.number().min(0).max(1), roces: z.number().min(0).max(1) });

/**
 * Importar una persona que ya existía en otro lado (la migración desde el estado del juego, sección 22.4).
 * Es idempotente: importar dos veces la misma persona deja lo mismo. La memoria y el historial entran tal como estaban.
 */
export const EntradaDeImportar = z.object({
  identidad: Identidad,
  personaId: Id,
  idempotencia: Idempotencia,
  ahoraMs: InstanteMs,
  nombre: z.string().min(1).max(80),
  rasgos: z.object({ cautela: z.number().min(0).max(1), ambicion: z.number().min(0).max(1), empatia: z.number().min(0).max(1), disciplina: z.number().min(0).max(1) }),
  defectos: z.array(z.string().max(40)).max(6),
  relaciones: z.record(z.string().max(64), Relacion),
  memoria: z.unknown().optional(),
  historial: z.unknown().optional(),
});
export type EntradaDeImportar = z.infer<typeof EntradaDeImportar>;
