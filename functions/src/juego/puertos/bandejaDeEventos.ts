import type { DecisionDeBandeja, EntradaDeBandeja, Evento } from '@light-delay/contrato';

/** Lo que se guardó de una clasificación de un tipo de evento: para qué conjunto de intereses, cuándo, y cuáles calzaron (`personaId|interesId`). */
export interface EntradaDeCache {
  readonly version: string;
  readonly enMs: number;
  readonly calzan: readonly string[];
}

/** Caché de las clasificaciones, por mundo y tipo de evento. Se invalida solo: la versión del conjunto de intereses cambia con cualquier alta, baja o vencimiento. */
export interface CacheDeClasificacion {
  leer(mundoId: string, tipo: string): Promise<EntradaDeCache | undefined>;
  guardar(mundoId: string, tipo: string, entrada: EntradaDeCache): Promise<void>;
}

export interface ResultadoDeEnrutar {
  readonly entradas: readonly EntradaDeBandeja[];
  readonly decisiones: readonly DecisionDeBandeja[];
  /** Los eventos que ya no hay que volver a mirar. */
  readonly enrutados: readonly string[];
}

/**
 * La bandeja general (los eventos del mundo) y la de cada miembro (lo que le llegó por sus intereses, con un marcador de
 * hasta dónde leyó, que vive en su persona). Entregar es idempotente: repetirlo con lo mismo no duplica nada.
 */
export interface BandejaDeEventos {
  /** Los eventos que todavía no pasaron por el router, del más viejo al más nuevo. */
  eventosSinEnrutar(mundoId: string, limite: number): Promise<readonly Evento[]>;
  /** Escribe las entradas y el registro de decisiones y marca los eventos como enrutados, todo junto. */
  entregar(mundoId: string, resultado: ResultadoDeEnrutar): Promise<void>;
  /** Lo que le llegó a un miembro después de `desdeMs` (por el instante del evento), del más viejo al más nuevo. */
  entradasDe(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]>;
  /** Los miembros que tienen entradas que todavía no se les contaron. */
  miembrosConEntradasSinVer(mundoId: string, limite: number): Promise<readonly string[]>;
  /** Lo que le llegó al miembro y todavía no se le contó, del más viejo al más nuevo (por el instante en que el router se lo puso), sin mirar nada anterior a `desdeMs`. */
  entradasSinVer(mundoId: string, personaId: string, desdeMs: number, limite: number): Promise<readonly EntradaDeBandeja[]>;
  /** Deja anotado por qué un miembro con entradas sin ver no se despertó (cupo agotado, falla); `null` lo borra cuando se lo pudo despertar. */
  anotarMotivoSinDespertar(mundoId: string, personaId: string, motivo: string | null, enMs: number): Promise<void>;
  /** El motivo anotado de los miembros que siguen con entradas sin ver, por id. */
  motivosSinDespertar(mundoId: string, limite: number): Promise<Readonly<Record<string, string>>>;
  /** Da por contado todo lo que se le puso en la bandeja hasta `hastaMs` (por el instante en que el router se lo puso). Si llegó algo más nuevo, sigue habiendo entradas sin ver. */
  marcarVistas(mundoId: string, personaId: string, hastaMs: number): Promise<void>;
}
