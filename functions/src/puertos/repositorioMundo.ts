import type { Json, NucleoGuardado } from '@light-delay/motor';

/** Registro de un comando ya procesado: sirve para que repetirlo no duplique nada. */
export interface RegistroComando {
  readonly idempotencia: string;
  readonly respuesta: Json;
  readonly procesadoEn: number;
}

/** Datos del documento `mundos/{m}` que usa el avance en segundo plano. Lo que no se indica, no se toca. */
export interface MetaDelMundo {
  /** Instante del próximo evento de la agenda, o `null` si no hay. */
  readonly proximoEventoMs?: number | null;
  /** Última vez que alguien abrió la sesión (para la hibernación). */
  readonly ultimaAperturaMs?: number;
}

export interface CambiosDelMundo {
  readonly meta?: MetaDelMundo;
  readonly nucleo: NucleoGuardado;
  /** Solo al crear el mundo: quiénes lo pueden leer (`mundos/{m}.miembros`). */
  readonly miembros?: readonly string[];
  /** Huella de cada proyección vigente (para escribir solo las que cambian). */
  readonly huellas: Readonly<Record<string, string>>;
  /** Solo las proyecciones nuevas o cambiadas. */
  readonly escribir: readonly { readonly ruta: string; readonly datos: { readonly [k: string]: Json } }[];
  /** Proyecciones que dejaron de existir. */
  readonly borrar: readonly string[];
  /** Colecciones de solo agregar: mensajes, bitácora, movimientos. */
  readonly anexos: readonly Json[];
  /** Bandeja de salida: push y trabajos de IA (se escribe en la misma transacción). */
  readonly salida: readonly Json[];
  readonly comando: RegistroComando;
}

export interface TransaccionMundo {
  leerComando(idempotencia: string): Promise<RegistroComando | undefined>;
  /** El núcleo guardado y las huellas de las proyecciones, o `undefined` si el mundo no existe. */
  leerNucleo(): Promise<{ readonly guardado: unknown; readonly huellas: Readonly<Record<string, string>> } | undefined>;
  guardar(cambios: CambiosDelMundo): Promise<void>;
}

/** Choque de escrituras: otro proceso tocó el núcleo; la unidad de trabajo reintenta toda la transacción. */
export class ConflictoDeEscritura extends Error {
  constructor() {
    super('El núcleo cambió durante la transacción');
    this.name = 'ConflictoDeEscritura';
  }
}

export interface RepositorioMundo {
  /** Corre `fn` como una transacción sobre un mundo; reintenta si hay `ConflictoDeEscritura`. */
  transaccion<T>(mundoId: string, fn: (tx: TransaccionMundo) => Promise<T>): Promise<T>;
}

export interface MundoPendiente {
  readonly mundoId: string;
  readonly proximoEventoMs: number;
  readonly ultimaAperturaMs: number;
}

/** Consulta para el avance en segundo plano: mundos con eventos vencidos. */
export interface ConsultaMundos {
  mundosConEventosVencidos(ahoraMs: number): Promise<readonly MundoPendiente[]>;
}
