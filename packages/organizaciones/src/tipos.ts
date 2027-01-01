import type { ComercioDeCliente } from '@light-delay/contrato';
/**
 * Una organización (docs/arquitectura-activos.md, 1.2): privada o gobierno, con una función en el mundo, una cultura y una
 * caja. El proveedor es dueño de estos datos; el motor del juego solo ve una foto de la caja. Todo puro.
 */
import type { TipoDeOrganizacion } from '@light-delay/contrato';

/** Qué hace la organización en el mundo. Es una etiqueta de la organización, no una regla del juego. */
export const FUNCIONES = [
  'gobierno',
  'banco',
  'arrendador',
  'taller',
  'astillero',
  'productor-de-combustible',
  'estacion-de-carga',
  'lanzadora',
  'consumo-final',
  'cliente',
  'empresa-del-jugador',
] as const;
export type FuncionDeOrganizacion = (typeof FUNCIONES)[number];

export interface PoliticaDeOrganizacion {
  /** Gobierno: impuesto sobre toda operación comercial (el comprador lo paga encima del precio). */
  readonly tasaDeImpuesto?: number;
  /** Banco: la tasa mensual mínima a la que presta (perilla del administrador). Sin esto, presta a lo que se charle dentro del tope. */
  readonly tasaMensualDePrestamo?: number;
}

export interface Organizacion {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: TipoDeOrganizacion;
  readonly funcion: FuncionDeOrganizacion;
  readonly rubro: string;
  /** Dónde opera (productores, estaciones, lanzadoras): el cuerpo en el que está. Las demás no tienen sede fija. */
  readonly cuerpo?: 'tierra' | 'luna' | undefined;
  /** Solo las empresas de un jugador tienen dueño humano; el resto es simulado. */
  readonly duenoUid?: string | undefined;
  /** Cómo es la organización por dentro, en palabras (la leen sus miembros y quien negocia con ella). */
  readonly cultura: string;
  /** Solo los clientes: lo que consumen y producen (de ahí salen sus pedidos). */
  readonly comercio?: ComercioDeCliente | undefined;
  /** Créditos en la cuenta de la organización. */
  readonly caja: number;
  /** La persona que atiende a quien llega (solo organizaciones simuladas). Se crea al darle vida. */
  readonly contactoId?: string | undefined;
  readonly politica?: PoliticaDeOrganizacion | undefined;
}
