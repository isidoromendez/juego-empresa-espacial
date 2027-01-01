/**
 * Contrato del proveedor de organizaciones (docs/arquitectura-activos.md, secciones 1.2, 1.3 y 4 bis). El proveedor es dueño
 * de lo que una organización **es**: identidad, cultura, caja y contacto. El motor del juego no importa su código: solo
 * conoce estos tipos. La plata se conserva: toda transferencia tiene dos puntas y nada se crea ni se destruye después de
 * generar el mundo.
 */
import { z } from 'zod';

const Id = z.string().min(1).max(64);

export const TIPOS_DE_ORGANIZACION = ['privada', 'gobierno'] as const;
export const TipoDeOrganizacion = z.enum(TIPOS_DE_ORGANIZACION);
export type TipoDeOrganizacion = z.infer<typeof TipoDeOrganizacion>;

/** Una punta de una transferencia: una organización o una persona (su plata propia vive en su cuenta). */
export const Parte = z.object({ tipo: z.enum(['organizacion', 'persona']), id: Id });
export type Parte = z.infer<typeof Parte>;

export const CONCEPTOS_DE_TRANSFERENCIA = [
  'compra',
  'impuesto',
  'sueldo',
  'impuesto-del-sueldo',
  'alquiler',
  'reparacion',
  'indemnizacion',
  'prestamo',
  'rescate',
  'gasto',
] as const;
export const ConceptoDeTransferencia = z.enum(CONCEPTOS_DE_TRANSFERENCIA);
export type ConceptoDeTransferencia = z.infer<typeof ConceptoDeTransferencia>;

/** Un movimiento de plata con dos puntas. El `id` es la clave de idempotencia: aplicarla dos veces es lo mismo que una. */
export const Transferencia = z.object({
  id: Id,
  de: Parte,
  a: Parte,
  monto: z.number().int().positive(),
  concepto: ConceptoDeTransferencia,
  enMs: z.number().int().nonnegative(),
  nota: z.string().max(200).optional(),
});
export type Transferencia = z.infer<typeof Transferencia>;

/** Lo que el motor ve de una organización al leer: la foto de su caja. La verdad está en el proveedor. */
export interface FotoDeOrganizacion {
  readonly id: string;
  readonly caja: number;
  readonly tasaDeImpuesto?: number;
}

/** Ids fijos de las organizaciones que el mundo siempre tiene: el motor y el proveedor se entienden por ellos. */
export const ORGANIZACION_GOBIERNO = 'o-gobierno';
export const ORGANIZACION_BANCO = 'o-banco';
export const ORGANIZACION_ARRENDADOR = 'o-arrendador';
export const ORGANIZACION_TALLER = 'o-taller';
/** Algo que un cliente gasta o acumula: cuánto por día, cuánto le entra y con cuánto arranca. */
export interface BienDeCliente {
  readonly nombre: string;
  readonly porDia: number;
  readonly capacidadKg: number;
  readonly inicialKg: number;
}

/** El comercio de un cliente simulado: lo que consume, lo que produce y de qué tamaño pide los envíos. */
export interface ComercioDeCliente {
  readonly consume: readonly BienDeCliente[];
  readonly produce: readonly BienDeCliente[];
  readonly pedidoMinKg: number;
  readonly pedidoMaxKg: number;
}

/** Lo que necesita el motor para calcular qué le falta o le sobra a un cliente. */
export interface PerfilDeCliente extends ComercioDeCliente {
  readonly sitio: 'tierra' | 'luna';
}

/** Un cliente como lo propone la IA: quién es y qué mueve. Los números los pone el proveedor de organizaciones. */
export interface ClientePropuesto {
  readonly nombre: string;
  readonly rubro: string;
  readonly cultura: string;
  readonly sitio: 'tierra' | 'luna';
  readonly consume: readonly string[];
  readonly produce: readonly string[];
}

/** Impuesto sobre un monto, redondeado a créditos enteros. */
export const impuestoDe = (monto: number, tasa: number): number => Math.round(monto * tasa);

export const parteDeOrganizacion = (id: string): Parte => ({ tipo: 'organizacion', id });
export const parteDePersona = (id: string): Parte => ({ tipo: 'persona', id });
