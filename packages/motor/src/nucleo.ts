/**
 * Núcleo del mundo: todo el estado que el motor necesita para decidir
 * (docs/arquitectura-backend.md, sección 4). Es un valor inmutable; se guarda
 * como un solo documento por mundo (`mundos/{m}/nucleo/actual`, solo servidor)
 * junto con su versión, y al cargarlo pasa por `migrar`.
 *
 * Lo que crece sin límite (mensajes, bitácora, movimientos) no va acá.
 */
import { type Estado, estadoInicial } from './agenda.js';
import type { Finanzas } from './economia.js';
import { finanzasIniciales } from './economia.js';
import type { Ubicacion } from './espacio.js';
import type { Sitio } from './lugares.js';
import { type FisicaDeActivo, type Interes, MAX_ALTAS_PENDIENTES, type OfertaDeNave, type OperacionDeActivo, type Transferencia } from '@light-delay/contrato';
import type { Trayectoria } from './trayectoria.js';

export const VERSION_NUCLEO = 5;

/**
 * Una persona que el juego tiene que dar de alta en el proveedor (o a la que le abre una relación): quién crea a la
 * persona —con sus rasgos, defectos y relaciones— es el proveedor, no el motor (etapa 4g). Solo los personajes de
 * contenido a mano traen rasgos fijos. La capa de entrada lo lleva y lo saca de acá.
 */
export interface AltaPendiente {
  readonly personaId: string;
  /** Sin nombre, la persona nace del proveedor, que se lo inventa (N1). */
  readonly nombre?: string | undefined;
  /** Para quién nace y dónde vive, para que el proveedor escriba su identidad (N1). */
  readonly perfil?: { readonly puesto: string; readonly empresa: string; readonly rubro: string; readonly lugar?: string | undefined; readonly mercado?: { readonly sueldoReferencia: number; readonly origen: 'mismo-puesto' | 'todos-los-puestos' | 'economia-general'; readonly cantidad: number } | undefined } | undefined;
  readonly rasgos?: { readonly cautela: number; readonly ambicion: number; readonly empatia: number; readonly disciplina: number } | undefined;
  readonly defectos?: readonly string[] | undefined;
  /** Con qué empresa empieza a tratar. */
  readonly trataCon?: string | undefined;
  /** Lo que le importa por su puesto, en palabras: el proveedor lo guarda como interés de área (permanente) en la bandeja de eventos. */
  readonly area?: string | undefined;
  /** Puesto, empresa y rubro: con esto el modelo escribe el interés de área; `area` es el respaldo (etapa 7). */
  readonly rol?: { readonly puesto: string; readonly empresa: string; readonly rubro: string } | undefined;
}

/** Un hecho claro de lo que le pasó a un miembro: acierto, error o dudoso (lo que dependió de la suerte). El historial es del proveedor. */
export interface HechoPendiente {
  readonly personaId: string;
  readonly enMs: number;
  readonly clase: 'acierto' | 'error' | 'dudoso';
  readonly area: string;
  readonly sujeto?: string | undefined;
}

export interface Empresa {
  readonly id: string;
  readonly nombre: string;
  readonly rubro: string;
  /** `null` = empresa simulada, sin dueño humano. */
  readonly duenoUid: string | null;
  readonly finanzas: Finanzas;
}


export interface Persona {
  readonly id: string;
  readonly nombre: string;
  readonly puesto: string;
  /** Empresa donde trabaja (`null` = independiente o candidato). */
  readonly empresaId: string | null;
  readonly ubicacion: Ubicacion;
  /** Cómo es el trato con el dueño, en palabras. Lo trae el proveedor al leer; el motor solo lo muestra. */
  readonly trato?: readonly string[];
  /** A qué cambios del entorno se le avisa (su memoria; lo trae el proveedor al leer). Sin esto vale la base de su puesto. */
  /** Lo que le importa que le avisen en la bandeja de eventos (su memoria; lo trae el proveedor al leer, solo los vigentes). Ausente = ninguno. */
  readonly intereses?: readonly Interes[];
  /** Versión del conjunto de intereses vigentes: cambia con cualquier alta, baja o vencimiento (invalida el caché del clasificador). Ausente = sin intereses. */
  readonly versionDeIntereses?: string;
  /** Canal de la empresa: hasta qué instante (ms) leyó lo que le llegó. Al despertarse ve lo que llegó después. */
  readonly leidoCanalMs?: number;
  /** Solo en los candidatos: a qué aviso respondieron y cuánto piden por mes. */
  readonly candidatura?: { readonly avisoId: string; readonly empresaId: string; readonly sueldoPedido?: number; readonly llegoEn?: number; readonly informe?: string };
}

/** Un aviso de empleo publicado por una empresa del jugador. */
export interface Aviso {
  readonly id: string;
  readonly empresaId: string;
  readonly puesto: string;
  readonly publicadoEn: number;
  readonly esperados: number;
  readonly recibidos: number;
  readonly estado: 'abierto' | 'cerrado';
}

export type EstadoActivo = 'en-tierra' | 'en-viaje' | 'en-orbita-lunar' | 'en-luna' | 'en-mantenimiento';

export interface Activo {
  readonly id: string;
  readonly empresaId: string;
  readonly matricula: string;
  readonly modelo: string;
  readonly estado: EstadoActivo;
  readonly ubicacion: Ubicacion;
  readonly trayectoria: Trayectoria | null;
  /** Piloto que la tiene en un viaje (hasta que vuelve a la Tierra). */
  readonly pilotoId?: string;
  /** La unidad en el proveedor de activos: ahí viven su serie, su tanque, su combustible y su historial. El motor solo sabe dónde y cuándo está. */
  readonly unidadId?: string;
  /** Foto de lo físico, que la capa de entrada compone al leer (la verdad está en el proveedor). */
  readonly fisica?: FisicaDeActivo;
}

/** Una opción de una decisión: cuesta algo y tiene un riesgo de salir mal. */
export interface OpcionDeDecision {
  readonly id: string;
  readonly texto: string;
  /** Créditos que salen de la caja al elegirla. */
  readonly costo: number;
  /** Probabilidad (0 a 1) de que salga mal. */
  readonly riesgo: number;
}

/** Algo que el dueño debe resolver antes de que venza; si no, se toma la opción por defecto. */
export interface Decision {
  readonly id: string;
  readonly empresaId: string;
  readonly pedidoId: string;
  readonly titulo: string;
  readonly texto: string;
  readonly opciones: readonly OpcionDeDecision[];
  readonly porDefecto: string;
  readonly venceMs: number;
  readonly estado: 'abierta' | 'resuelta';
  readonly elegida?: string;
  readonly porOmision?: boolean;
  readonly salioMal?: boolean;
}

/** Una existencia que cambia a un ritmo por día (negativo: se gasta; positivo: se acumula), entre 0 y su capacidad. */
export interface ExistenciaDeCliente {
  readonly kg: number;
  readonly kgPorDia: number;
  readonly capacidadKg: number;
}

export interface EstadoDeCliente {
  readonly actualizadoMs: number;
  readonly consumo: ExistenciaDeCliente;
  readonly produccion: ExistenciaDeCliente;
}

/** Un envío que pide un cliente entre dos sitios (hoy Tierra y Luna). */
export interface Pedido {
  readonly id: string;
  readonly empresaId: string;
  readonly clienteId: string;
  readonly cliente: string;
  readonly carga: string;
  readonly kg: number;
  /** De dónde sale la carga. Ausente en los pedidos anteriores a los de vuelta: se lee como la Tierra. */
  readonly origen?: Sitio;
  readonly destino: Sitio;
  /** Lo que paga el cliente, en créditos, antes del impuesto. */
  readonly pago: number;
  /** Hasta cuándo se puede aceptar (ms reales). */
  readonly venceMs: number;
  readonly estado: 'abierto' | 'en-curso' | 'entregado' | 'vencido';
  /** Por qué existe el pedido, en palabras (lo que le falta o le sobra al cliente). */
  readonly causa?: string;
  readonly activoId?: string;
  readonly pilotoId?: string;
  /** Quién lo aceptó, si fue un miembro del equipo (ausente = lo aceptó el dueño). De ahí sale a quién se le anota el resultado. */
  readonly decididoPor?: string;
  /** Quién consultó al dueño por este pedido (un miembro del equipo): si vence sin respuesta, la duda es suya. Si nadie decidió nada (por ejemplo, no había nave libre), no es un hecho de nadie. */
  readonly consultadoA?: string;
  readonly salidaMs?: number;
  readonly llegadaMs?: number;
  /** Cuántas veces el cliente cambió lo que paga (regateo con un miembro): tiene tope. */
  readonly cambiosDePago?: number;
}

/** Un mensaje de un miembro a un contacto simulado que todavía espera respuesta. */
export interface MensajeAContacto {
  readonly id: string;
  readonly empresaId: string;
  readonly deId: string;
  readonly aId: string;
  readonly texto: string;
  readonly enMs: number;
  /** Cuándo le llega al contacto (la demora de señal según dónde está cada uno). */
  readonly llegaMs: number;
}

/** Cuándo se despierta un contacto por su cuenta y lo que le contestaron mientras tanto. */
export interface IniciativaDeContacto {
  readonly proximoMs: number;
  readonly notas: readonly string[];
}

export interface DatosMundo {
  readonly empresas: Readonly<Record<string, Empresa>>;
  readonly personas: Readonly<Record<string, Persona>>;
  readonly activos: Readonly<Record<string, Activo>>;
  /** Contador único de matrículas del mundo. */
  readonly contadorMatriculas: number;
  /** Avisos de empleo (ausente en los mundos anteriores a la etapa 5: se lee como vacío). */
  readonly avisos?: Readonly<Record<string, Aviso>>;
  /** Cuándo se hizo cada contratación (ms), para el tope por semana. Se poda a la última semana. */
  readonly contrataciones?: readonly number[];
  /** Pedidos de clientes (ausente en los mundos anteriores a la etapa 6: se lee como vacío). */
  readonly pedidos?: Readonly<Record<string, Pedido>>;
  /** Último número de pedido que se usó (los ids son `ped-N`). Nunca retrocede, aunque se poden pedidos viejos: así un id no se reutiliza. Ausente en mundos anteriores: se parte del mayor id existente. */
  readonly contadorPedidos?: number;
  /** `induccion` durante la primera sesión (tiempos comprimidos); termina al salir el primer envío. Ausente = tiempo real normal. */
  readonly fase?: 'induccion';
  /** Decisiones pendientes y resueltas (ausente antes de la 6.4). */
  readonly decisiones?: Readonly<Record<string, Decision>>;
  /** Personas que esperan para darse de alta en el proveedor (etapa 4g). Con tope: lo más viejo se descarta. */
  readonly altasPendientes?: readonly AltaPendiente[];
  /** Transferencias de plata con dos puntas que esperan a que la capa de entrada las lleve al proveedor de organizaciones (idempotentes por id). Con tope: lo más viejo se descarta. */
  readonly transferenciasPendientes?: readonly Transferencia[];
  /** Quemados y cargas de combustible que esperan a que la capa de entrada los lleve al proveedor de activos (idempotentes por id). Con tope: lo más viejo se descarta. */
  readonly operacionesDeActivosPendientes?: readonly OperacionDeActivo[];
  /** Lo que cada cliente simulado tiene, gasta y acumula (necesidades con causa). Ausente: parte de su estado inicial. */
  readonly clientes?: Readonly<Record<string, EstadoDeCliente>>;
  /** Préstamos vigentes con el banco (el banco calcula la deuda y los atrasos; la capa de entrada lo compone al leer). */
  readonly prestamos?: readonly { readonly id: string; readonly empresaId: string; readonly capital: number; readonly tasaMensual: number; readonly mesesAtrasados: number }[];
  /** Naves que se pueden conseguir hoy (compra o alquiler): la capa de entrada las compone al leer desde el proveedor de activos. */
  readonly ofertasDeNaves?: readonly OfertaDeNave[];
  /** Foto del impuesto vigente (la verdad es la política del gobierno en el proveedor de organizaciones): la capa de entrada la compone al leer. */
  readonly tasaDeImpuesto?: number;
  /** La primera persona del equipo (la que nace con la empresa y es la puerta para empezar). Es un dato: nada la busca por un id fijo. */
  readonly primerMiembroId?: string;
  /** Quién lleva la empresa del jugador cuando no es el primer miembro (solo en mundos armados a mano para pruebas). Ausente = el primer miembro. */
  readonly llevaLaEmpresaId?: string;
  /** Lo que le pasó a cada miembro y todavía no llegó a su historial (que es del proveedor de personas): la capa de entrada lo lleva y lo saca de acá. Con tope: lo más viejo se descarta (etapa 4f). */
  readonly hechosPendientes?: readonly HechoPendiente[];
  /** Miembros a los que les llegó la hora de mandar su parte y todavía no lo escribieron: se los despierta y ellos deciden qué decir y cuándo volver (etapa 4c). */
  readonly despertadores?: Readonly<Record<string, DespertadorPendiente>>;
  /** Lo que los miembros le escribieron a contactos simulados y todavía no contestaron (la capa de entrada los despierta y los saca de acá). */
  readonly mensajesAContactos?: readonly MensajeAContacto[];
  /** Los contactos simulados con iniciativa propia: cuándo se despiertan (ellos deciden cuándo volver) y lo que les contestaron. */
  readonly iniciativaDeContactos?: Readonly<Record<string, IniciativaDeContacto>>;
}

/** Una tarea que se sumó a un despertador que ya existía: lo que prometió el miembro y para qué hora lo había pedido. */
export interface TareaSumada {
  readonly pedidaMs: number;
  readonly nota: string;
}

export interface DespertadorPendiente {
  readonly empresaId: string;
  /** Desde cuándo cuenta el parte (el anterior). */
  readonly desdeMs: number;
  /** Cuándo les llegó la hora. */
  readonly hastaMs: number;
  /** Lo que el miembro se anotó al pedir que lo despertaran (con sus palabras), para acordarse de qué había prometido. */
  readonly nota?: string;
  /** Las otras tareas que se le sumaron a este despertador (el calendario las junta en el más cercano). */
  readonly tambien?: readonly TareaSumada[];
}

/** Reloj, azar, contador de eventos, agenda y datos del mundo. */
export type Nucleo = Estado<DatosMundo>;

/** Lo que se guarda en Firestore: el núcleo con su versión de esquema. */
export interface NucleoGuardado {
  readonly version: number;
  readonly nucleo: Nucleo;
}

export function crearNucleoVacio(semilla: number, ahoraMs: number): Nucleo {
  return estadoInicial<DatosMundo>(semilla, ahoraMs, { empresas: {}, personas: {}, activos: {}, contadorMatriculas: 0 });
}

/** Empresa nueva con el capital semilla. */
export function nuevaEmpresa(id: string, nombre: string, rubro: string, duenoUid: string | null): Empresa {
  return { id, nombre, rubro, duenoUid, finanzas: finanzasIniciales() };
}

/** Una migración pura: pasa el documento de la versión N a la N+1. */
export type Migracion = (dato: Record<string, unknown>) => Record<string, unknown>;

/**
 * Cadena de migraciones: `MIGRACIONES[n]` lleva de la versión `n` a la `n + 1`.
 * Cada cambio de esquema suma una función acá
 * (con su test de que no pierde datos).
 */
export const MIGRACIONES: Readonly<Record<number, Migracion>> = {
  /** v1 → v2: Hana Okafor (Selene Minerales) pasa a trabajar en la Luna, para tener a alguien con demora de señal. */
  1: (dato) => {
    const nucleo = dato['nucleo'] as { mundo?: { personas?: Record<string, { ubicacion: unknown }> } } | undefined;
    const selene = nucleo?.mundo?.personas?.['p-selene'];
    if (!nucleo?.mundo?.personas || !selene) return dato;
    return {
      ...dato,
      nucleo: {
        ...nucleo,
        mundo: {
          ...nucleo.mundo,
          personas: {
            ...nucleo.mundo.personas,
            'p-selene': { ...selene, ubicacion: { tipo: 'luna', latitudGrados: 8.5, longitudGrados: 31.4 } },
          },
        },
      },
    };
  },
  /** v2 → v3: la empresa del jugador suma a su jefa de RRHH (Marina Soler), con su sueldo. */
  2: (dato) => {
    const nucleo = dato['nucleo'] as { mundo?: { personas?: Record<string, unknown>; empresas?: Record<string, { finanzas?: { sueldos?: unknown[] } }> } } | undefined;
    const mundo = nucleo?.mundo;
    const empresa = mundo?.empresas?.['e-jugador'];
    if (!nucleo || !mundo?.personas || !empresa?.finanzas?.sueldos || mundo.personas[RRHH_DEL_JUGADOR.id]) return dato;
    const rrhh = {
      id: RRHH_DEL_JUGADOR.id,
      nombre: RRHH_DEL_JUGADOR.nombre,
      puesto: RRHH_DEL_JUGADOR.puesto,
      empresaId: 'e-jugador',
      ubicacion: { tipo: 'tierra', latitudGrados: 5.2, longitudGrados: -52.8 },
      rasgos: RRHH_DEL_JUGADOR.rasgos,
      defectos: [],
      relaciones: { 'e-jugador': { confianza: 0, lealtad: 0.3, roces: 0 } },
    };
    return {
      ...dato,
      nucleo: {
        ...nucleo,
        mundo: {
          ...mundo,
          personas: { ...mundo.personas, [RRHH_DEL_JUGADOR.id]: rrhh },
          empresas: {
            ...mundo.empresas,
            'e-jugador': { ...empresa, finanzas: { ...empresa.finanzas, sueldos: [...empresa.finanzas.sueldos, { id: RRHH_DEL_JUGADOR.id, mensual: RRHH_DEL_JUGADOR.sueldoMensual }] } },
          },
        },
      },
    };
  },
  /** v3 → v4: Tomás Aguirre pasa a ser gerente de operaciones de la empresa del jugador, con su sueldo. */
  3: (dato) => {
    const nucleo = dato['nucleo'] as { mundo?: { personas?: Record<string, { empresaId: unknown; relaciones?: Record<string, unknown> }>; empresas?: Record<string, { finanzas?: { sueldos?: { id: string }[] } }> } } | undefined;
    const mundo = nucleo?.mundo;
    const tomas = mundo?.personas?.['p-orbital'];
    const empresa = mundo?.empresas?.['e-jugador'];
    if (!nucleo || !mundo?.personas || !tomas || !empresa?.finanzas?.sueldos || tomas.empresaId === 'e-jugador') return dato;
    return {
      ...dato,
      nucleo: {
        ...nucleo,
        mundo: {
          ...mundo,
          personas: { ...mundo.personas, 'p-orbital': { ...tomas, empresaId: 'e-jugador', relaciones: { ...(tomas.relaciones ?? {}), 'e-jugador': { confianza: 0, lealtad: 0.3, roces: 0 } } } },
          empresas: {
            ...mundo.empresas,
            'e-jugador': { ...empresa, finanzas: { ...empresa.finanzas, sueldos: [...empresa.finanzas.sueldos.filter((s) => s.id !== 'p-orbital'), { id: 'p-orbital', mensual: 6000 }] } },
          },
        },
      },
    };
  },
  /**
   * v4 → v5: las personas dejan de llevar rasgos, defectos y relaciones, y el mundo deja de llevar memorias e historiales
   * (son del proveedor). Por las dudas, cada persona queda como alta pendiente con lo que tenía: si el proveedor ya la tiene
   * (lo normal), no pasa nada; si no, se crea igual que antes.
   */
  4: (dato) => {
    const nucleo = dato['nucleo'] as { mundo?: Record<string, unknown> } | undefined;
    const mundo = nucleo?.mundo;
    const personas = mundo?.['personas'] as Record<string, Record<string, unknown>> | undefined;
    if (!nucleo || !mundo || !personas) return dato;
    const altas: AltaPendiente[] = [];
    const limpias: Record<string, unknown> = {};
    for (const [id, p] of Object.entries(personas)) {
      const { rasgos, defectos, relaciones, ...resto } = p as { rasgos?: AltaPendiente['rasgos']; defectos?: string[]; relaciones?: Record<string, unknown> } & Record<string, unknown>;
      limpias[id] = resto;
      if (!rasgos) continue;
      const nombre = String(resto['nombre'] ?? id);
      const empresas = Object.keys(relaciones ?? {});
      if (empresas.length === 0) altas.push({ personaId: id, nombre, rasgos, defectos: defectos ?? [] });
      for (const e of empresas) altas.push({ personaId: id, nombre, rasgos, defectos: defectos ?? [], trataCon: e });
    }
    const { memorias: _m, historiales: _h, ...sinPersonales } = mundo as Record<string, unknown>;
    void _m;
    void _h;
    return { ...dato, nucleo: { ...nucleo, mundo: { ...sinPersonales, personas: limpias, altasPendientes: altas.slice(-MAX_ALTAS_PENDIENTES) } } };
  },
};

/**
 * La jefa de RRHH de los mundos viejos, que la recibieron en la migración 2 → 3. Las partidas nuevas ya no la usan: su primer miembro
 * nace del motor de miembros (ver `ID_DEL_PRIMER_MIEMBRO`) y el código no lo busca por este id.
 */
export const RRHH_DEL_JUGADOR = {
  id: 'p-rrhh',
  nombre: 'Marina Soler',
  puesto: 'Jefa de RRHH',
  rasgos: { cautela: 0.6, ambicion: 0.4, empatia: 0.7, disciplina: 0.7 },
  sueldoMensual: 6_000,
} as const;

/**
 * El primer miembro de una partida nueva es una persona de apoyo, no de un área: es la puerta para empezar a trabajar y puede
 * ocuparse de cualquier ámbito de la empresa. El cargo se sortea al crear la partida (decidido por Isidoro, 25/12/2026).
 * Su id es genérico (`ID_DEL_PRIMER_MIEMBRO`) y el mundo guarda cuál es en `primerMiembroId`: el código no lo busca por un id fijo.
 */
export const ID_DEL_PRIMER_MIEMBRO = 'p-1';
/** Lo que cobra por mes el primer miembro de una partida nueva. */
export const SUELDO_DEL_PRIMER_MIEMBRO = 6_000;
export const PUESTOS_DEL_PRIMER_MIEMBRO = ['Ayudante', 'Asistente', 'Auxiliar', 'Apoyo administrativo'] as const;

function esObjeto(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x);
}

/** Lleva cualquier versión guardada a la actual. Rechaza lo que no se puede entender. */
export function migrar(dato: unknown, migraciones: Readonly<Record<number, Migracion>> = MIGRACIONES, actual = VERSION_NUCLEO): Nucleo {
  if (!esObjeto(dato)) throw new TypeError('El núcleo guardado no es un objeto');
  let version = dato['version'];
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 0) {
    throw new TypeError('El núcleo guardado no tiene una versión válida');
  }
  if (version > actual) throw new RangeError(`El núcleo es de la versión ${version}, más nueva que la ${actual} que conoce este código`);
  let actualDato: Record<string, unknown> = dato;
  while (version < actual) {
    const paso = migraciones[version];
    if (!paso) throw new RangeError(`Falta la migración de la versión ${version} a la ${version + 1}`);
    actualDato = { ...paso(actualDato), version: version + 1 };
    version++;
  }
  const nucleo = actualDato['nucleo'];
  if (!esObjeto(nucleo) || !esObjeto(nucleo['mundo']) || !Array.isArray(nucleo['agenda'])) {
    throw new TypeError('El núcleo guardado está incompleto');
  }
  return nucleo as unknown as Nucleo;
}

export function guardable(nucleo: Nucleo): NucleoGuardado {
  return { version: VERSION_NUCLEO, nucleo };
}
