/**
 * Contrato de los documentos de lectura que la PWA ve (proyecciones del núcleo).
 * Son `strict`: si el motor agrega un campo que no está acá, la validación falla
 * y nadie lo publica sin querer (por ejemplo algo de lo oculto).
 */
import { z } from 'zod';

export const Lugar = z.enum(['tierra', 'orbita-terrestre', 'luna', 'orbita-lunar', 'transito']);

export const EmpresaProyectada = z.strictObject({
  nombre: z.string().min(1),
  rubro: z.string().min(1),
  duenoUid: z.string().nullable(),
});

export const FinanzasProyectadas = z.strictObject({
  caja: z.number(),
  gastoMensual: z.number().min(0),
  diaPagoSueldos: z.number().int().min(1).max(28),
  participacionDueno: z.number().min(0).max(1),
});

export const PersonaProyectada = z.strictObject({
  nombre: z.string().min(1),
  puesto: z.string().min(1),
  empresaId: z.string().nullable(),
  lugar: Lugar,
});

export const LegajoProyectado = z.strictObject({
  nombre: z.string().min(1),
  puesto: z.string().min(1),
  sueldo: z.number().min(0),
  /** La relación con el dueño, en palabras (nunca números). */
  trato: z.array(z.string()),
  /** Es la primera persona del equipo (la puerta para empezar); solo está en su legajo. */
  primero: z.literal(true).optional(),
});

export const AvisoProyectado = z.strictObject({
  puesto: z.string().min(1),
  estado: z.enum(['abierto', 'cerrado']),
  esperados: z.number().int().min(1),
  recibidos: z.number().int().min(0),
  publicadoEn: z.number(),
});

export const CandidaturaProyectada = z.strictObject({
  nombre: z.string().min(1),
  puesto: z.string().min(1),
  sueldoPedido: z.number().min(0),
  avisoId: z.string().min(1),
  /** El informe de quien recibió al candidato, cuando se pidió. */
  informe: z.string().nullable(),
  lugar: Lugar,
});

export const TrabajoProyectado = z.strictObject({
  cliente: z.string().min(1),
  carga: z.string().min(1),
  kg: z.number().min(0),
  origen: z.enum(['tierra', 'luna']),
  destino: z.enum(['tierra', 'luna']),
  /** Lo que paga el cliente, antes del impuesto. */
  pago: z.number().min(0),
  venceMs: z.number(),
  estado: z.enum(['abierto', 'en-curso', 'entregado', 'vencido']),
  activoId: z.string().nullable(),
  pilotoId: z.string().nullable(),
  llegadaMs: z.number().nullable(),
});

export const DecisionProyectada = z.strictObject({
  titulo: z.string().min(1),
  texto: z.string().min(1),
  opciones: z.array(z.strictObject({ id: z.string().min(1), texto: z.string().min(1), costo: z.number().min(0), riesgo: z.number().min(0).max(1) })).min(2),
  porDefecto: z.string().min(1),
  venceMs: z.number(),
  estado: z.enum(['abierta', 'resuelta']),
  elegida: z.string().nullable(),
  porOmision: z.boolean(),
  salioMal: z.boolean(),
});

export const ActivoProyectado = z.strictObject({
  matricula: z.string().regex(/^[A-Z]{2}-[A-Z]{2}-\d{4}$/),
  modelo: z.string().min(1),
  estado: z.enum(['en-tierra', 'en-viaje', 'en-orbita-lunar', 'en-luna', 'en-mantenimiento']),
  lugar: Lugar,
  trayectoria: z
    .strictObject({
      salidaMs: z.number(),
      llegadaMs: z.number(),
      puntos: z.array(z.strictObject({ tMs: z.number(), posicionKm: z.tuple([z.number(), z.number(), z.number()]) })),
    })
    .nullable(),
});

/** Quién integra un canal (además del dueño, que está en todos los suyos). */
export const IntegranteDeCanal = z.strictObject({ nombre: z.string().min(1), puesto: z.string() });

export const CanalProyectado = z.discriminatedUnion('tipo', [
  /** El canal de la empresa: todos los miembros y el dueño. */
  z.strictObject({ tipo: z.literal('empresa'), titulo: z.string().min(1), subtitulo: z.string(), empresaId: z.string().min(1), miembros: z.array(IntegranteDeCanal) }),
  z.strictObject({ tipo: z.literal('persona'), titulo: z.string().min(1), subtitulo: z.string(), personaId: z.string().min(1), lugar: Lugar, miembros: z.array(IntegranteDeCanal) }),
  z.strictObject({
    tipo: z.enum(['puente', 'telemetria', 'alertas']),
    titulo: z.string().min(1),
    subtitulo: z.string(),
    activoId: z.string().min(1),
    lugar: Lugar,
  }),
]);

/** Mensaje de un canal (anexo, no proyección): lo escribe el servidor y la app lo lee cuando llega su hora.
 *  En Firestore `visibleDesde` se guarda como marca de tiempo; acá va en ms. */
export const MensajeDeCanal = z.strictObject({
  de: z.enum(['jugador', 'persona']),
  /** En el canal de la empresa: quién escribió (cuando es una persona). */
  deNombre: z.string().min(1).max(80).optional(),
  /** En el canal de la empresa: el id de quien escribió. */
  deId: z.string().min(1).max(80).optional(),
  texto: z.string().min(1).max(1000),
  /** Cuándo salió, en ms reales. */
  txMs: z.number(),
  /** Δt de ida, en ms. */
  demoraMs: z.number().min(0),
  /** Cuándo llega a su destinatario y cuándo se confirma la llegada (ms reales). */
  rxMs: z.number(),
  ackMs: z.number(),
  /** Desde cuándo el jugador lo puede leer. */
  visibleDesde: z.number(),
});

/** Catálogo cerrado de módulos de Operaciones (docs/modulos.md): la IA elige de acá, no inventa pantallas. */
export const MODULOS_DE_OPERACIONES = ['mapa-orbital', 'trayectoria', 'grilla-de-bahias', 'diagnostico', 'produccion', 'inventario', 'cartera', 'telemetria', 'linea-de-tiempo'] as const;

/** Plantilla del rubro (anexo `empresas/{id}/plantilla/actual`): cómo se llaman las piezas y qué módulos usa Operaciones. */
export const PlantillaDeRubro = z.strictObject({
  rubro: z.string().min(1).max(60),
  nombres: z.strictObject({
    trabajo: z.string().min(2).max(30),
    trabajos: z.string().min(2).max(30),
    activo: z.string().min(2).max(30),
    activos: z.string().min(2).max(30),
  }),
  modulos: z.array(z.enum(MODULOS_DE_OPERACIONES)).min(1).max(6).refine((m) => new Set(m).size === m.length, 'módulos repetidos'),
  tiposDeTrabajo: z.array(z.string().min(2).max(40)).min(1).max(5),
  /** Quién la armó: a mano (las tres del catálogo), la IA o el respaldo genérico. */
  origen: z.enum(['manual', 'ia', 'respaldo']),
});
export type PlantillaDeRubro = z.infer<typeof PlantillaDeRubro>;

const RUTAS: readonly (readonly [RegExp, z.ZodType])[] = [
  [/^empresas\/[^/]+$/, EmpresaProyectada],
  [/^empresas\/[^/]+\/privado\/finanzas$/, FinanzasProyectadas],
  [/^empresas\/[^/]+\/legajos\/[^/]+$/, LegajoProyectado],
  [/^empresas\/[^/]+\/activos\/[^/]+$/, ActivoProyectado],
  [/^empresas\/[^/]+\/avisos\/[^/]+$/, AvisoProyectado],
  [/^empresas\/[^/]+\/trabajos\/[^/]+$/, TrabajoProyectado],
  [/^empresas\/[^/]+\/decisiones\/[^/]+$/, DecisionProyectada],
  [/^empresas\/[^/]+\/candidaturas\/[^/]+$/, CandidaturaProyectada],
  [/^personas\/[^/]+$/, PersonaProyectada],
  [/^empresas\/[^/]+\/plantilla\/actual$/, PlantillaDeRubro],
  [/^empresas\/[^/]+\/canales\/[^/]+$/, CanalProyectado],
  [/^empresas\/[^/]+\/canales\/[^/]+\/mensajes\/[^/]+$/, MensajeDeCanal],
];

/** Valida el documento de una proyección según su ruta. Falla si la ruta no está en el contrato. */
export function validarProyeccion(ruta: string, datos: unknown): { ok: true } | { ok: false; motivo: string } {
  const esquema = RUTAS.find(([re]) => re.test(ruta))?.[1];
  if (!esquema) return { ok: false, motivo: `La ruta ${ruta} no está en el contrato` };
  const r = esquema.safeParse(datos);
  return r.success ? { ok: true } : { ok: false, motivo: r.error.message };
}
