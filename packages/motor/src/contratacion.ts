/**
 * Contratación (etapa 5.1): el dueño publica un aviso para un puesto y el motor programa
 * la llegada de 3 candidatos con el tiempo. Los candidatos son personas sin empresa, con
 * rasgos y defectos ocultos como cualquier otra. Todo puro: el azar y la hora entran por parámetro.
 * Los números (cuántos, cuándo, cuánto piden) son propuestas.
 */
import { type Manejador, type NuevoEvento, agendar } from './agenda.js';
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { registrarMovimientos } from './dinero.js';
import { type Movimiento, PARAMETROS_ECONOMIA, gastoMensual } from './economia.js';
import type { AltaPendiente, Aviso, DatosMundo, Nucleo, Persona } from './nucleo.js';
import { areaDelRol, pedirAlta } from './altas.js';
import { guardarInforme } from './informe.js';
import {
  ESPERA_MAXIMA_DEL_CANDIDATO_DIAS,
  LARGO_MAXIMO_DE_PUESTO,
  MAX_AVISOS_ABIERTOS_POR_EMPRESA,
  MAX_CANDIDATOS_ESPERANDO_POR_EMPRESA,
  MAX_CANDIDATOS_POR_AVISO,
  MAX_CONTRATACIONES_POR_SEMANA,
  MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR,
  VENCIMIENTO_DE_AVISO_DIAS,
} from '@light-delay/contrato';
import type { ResultadoDeDecision } from './operaciones.js';
import { puedeActuarEn } from './operaciones.js';

export const CANDIDATURA = 'candidatura';
export const CANDIDATO_SE_VA = 'candidato-se-va';
export const AVISO_VENCE = 'aviso-vence';

const SEMANA_MS = 7 * 24 * 3_600_000;

/** Un puesto es un texto corto y legible: letras, números, espacios y signos simples. */
export const esPuestoValido = (puesto: string): boolean => puesto.trim().length >= 2 && puesto.length <= LARGO_MAXIMO_DE_PUESTO && /^[\p{L}\p{N} .,'\-/]+$/u.test(puesto.trim());
export const CANDIDATOS_POR_AVISO = MAX_CANDIDATOS_POR_AVISO;

const MIN = 60_000;
const HORA = 60 * MIN;
const DIA = 24 * HORA;
/** (propuesta) El primero llega entre 30 y 90 minutos de publicado el aviso; cada otro, entre 2 y 10 horas después del anterior. */
const PRIMERO_MS = [30 * MIN, 90 * MIN] as const;
const ENTRE_MS = [2 * HORA, 10 * HORA] as const;
/** (propuesta) En la primera sesión los candidatos llegan en minutos: el primero entre 1 y 2, los otros entre 1 y 2 después. */
const PRIMERO_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;
const ENTRE_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;
/** (propuesta) Si hay demasiados candidatos esperando respuesta, el que iba a llegar se demora este lapso y vuelve a intentar. */
const DEMORA_POR_FILA_MS = 6 * HORA;

const CIUDADES: readonly { readonly tipo: 'tierra'; readonly latitudGrados: number; readonly longitudGrados: number }[] = [
  { tipo: 'tierra', latitudGrados: -34.6, longitudGrados: -58.4 },
  { tipo: 'tierra', latitudGrados: 5.2, longitudGrados: -52.8 },
  { tipo: 'tierra', latitudGrados: 28.5, longitudGrados: -80.6 },
  { tipo: 'tierra', latitudGrados: 40.4, longitudGrados: -3.7 },
];

export class AvisoInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'AvisoInvalido';
  }
}

export const avisosDe = (mundo: DatosMundo): Readonly<Record<string, Aviso>> => mundo.avisos ?? {};

/** Publica un aviso y agenda la llegada de los candidatos. Falla si el puesto no existe, o si ya hay un aviso abierto para ese puesto. */
export function publicarAviso(nucleo: Nucleo, empresaId: string, puesto: string, ahoraMs: number): { readonly nucleo: Nucleo; readonly avisoId: string } {
  const empresa = nucleo.mundo.empresas[empresaId];
  if (!empresa || empresa.duenoUid === null) throw new AvisoInvalido('Esa empresa no puede publicar avisos.');
  if (!esPuestoValido(puesto)) throw new AvisoInvalido('Ese puesto no es válido.');
  puesto = puesto.trim();
  const avisos = avisosDe(nucleo.mundo);
  if (Object.values(avisos).filter((a) => a.empresaId === empresaId && a.estado === 'abierto').length >= MAX_AVISOS_ABIERTOS_POR_EMPRESA) throw new AvisoInvalido('Ya hay demasiados avisos abiertos a la vez.');
  if (Object.values(avisos).some((a) => a.empresaId === empresaId && a.puesto === puesto && a.estado === 'abierto')) {
    throw new AvisoInvalido('Ya hay un aviso abierto para ese puesto.');
  }
  const avisoId = `av-${Object.keys(avisos).length + 1}`;
  const comprimido = nucleo.mundo.fase === 'induccion';
  const [min, max] = comprimido ? PRIMERO_INDUCCION_MS : PRIMERO_MS;
  const s = enteroEntre(nucleo.azar, min, max);
  const aviso: Aviso = { id: avisoId, empresaId, puesto, publicadoEn: ahoraMs, esperados: CANDIDATOS_POR_AVISO, recibidos: 0, estado: 'abierto' };
  const publicado: Nucleo = { ...nucleo, azar: s.azar, mundo: { ...nucleo.mundo, avisos: { ...avisos, [avisoId]: aviso } } };
  // Llega uno solo; cuando llega, el mundo agenda el siguiente. Y el aviso vence a los pocos días aunque falten.
  return {
    nucleo: agendar(publicado, [
      { en: ahoraMs + s.valor, tipo: CANDIDATURA, datos: { avisoId, n: 1 } },
      { en: ahoraMs + VENCIMIENTO_DE_AVISO_DIAS * DIA, tipo: AVISO_VENCE, datos: { avisoId } },
    ]),
    avisoId,
  };
}

/** Cómo está el mercado laboral para un puesto: lo que cobra la gente del mismo puesto, si no hay, los sueldos de todos, y si no hay nada, el nivel general de la economía. Se calcula cada vez: no hay tabla ni valor guardado. */
export function mercadoLaboral(mundo: DatosMundo, puesto: string): NonNullable<NonNullable<AltaPendiente['perfil']>['mercado']> {
  const todos: { readonly mensual: number; readonly puesto: string }[] = [];
  for (const e of Object.values(mundo.empresas)) for (const s of e.finanzas.sueldos) if (s.mensual > 0) todos.push({ mensual: s.mensual, puesto: (mundo.personas[s.id]?.puesto ?? '').trim().toLowerCase() });
  const mediana = (v: readonly number[]): number => {
    const o = [...v].sort((x, y) => x - y);
    return o.length % 2 ? o[(o.length - 1) / 2]! : Math.round((o[o.length / 2 - 1]! + o[o.length / 2]!) / 2);
  };
  const iguales = todos.filter((t) => t.puesto === puesto.trim().toLowerCase()).map((t) => t.mensual);
  if (iguales.length > 0) return { sueldoReferencia: mediana(iguales), origen: 'mismo-puesto', cantidad: iguales.length };
  if (todos.length > 0) return { sueldoReferencia: mediana(todos.map((t) => t.mensual)), origen: 'todos-los-puestos', cantidad: todos.length };
  return { sueldoReferencia: PARAMETROS_ECONOMIA.sueldoComun, origen: 'economia-general', cantidad: 0 };
}

const elegir = <T>(lista: readonly T[], azar: EstadoAzar): { valor: T; azar: EstadoAzar } => {
  const s = enteroEntre(azar, 0, lista.length - 1);
  return { valor: lista[s.valor]!, azar: s.azar };
};

/** Mientras el proveedor de personas no lo da de alta, la persona todavía no tiene nombre: lo inventa el proveedor al nacer (N1). */
export const NOMBRE_PENDIENTE = 'Persona nueva';

/** Candidatos de una empresa que todavía esperan respuesta. */
const esperando = (mundo: DatosMundo, empresaId: string): number => Object.values(mundo.personas).filter((p) => p.candidatura?.empresaId === empresaId).length;

/**
 * Llega un candidato, de a uno. Frenos duros: el aviso vencido o cerrado no recibe más; con demasiados candidatos esperando respuesta
 * en la empresa, el que iba a llegar se demora. Su nombre, historia, rasgos y el sueldo que pide los decide el proveedor de personas
 * al darlo de alta, con el estado del mercado laboral delante; acá solo se sortea dónde vive. Si faltan, el mundo agenda el próximo.
 */
export const manejadorCandidatura: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { avisoId, n } = evento.datos as { avisoId: string; n: number };
  const aviso = avisosDe(mundo)[avisoId];
  if (!aviso || aviso.estado !== 'abierto') return { mundo, azar }; // el aviso ya no existe o se cerró
  if (evento.en >= aviso.publicadoEn + VENCIMIENTO_DE_AVISO_DIAS * DIA) return { mundo: cerrarAviso(mundo, avisoId), azar };
  if (esperando(mundo, aviso.empresaId) >= MAX_CANDIDATOS_ESPERANDO_POR_EMPRESA) {
    return { mundo, azar, nuevos: [{ en: evento.en + DEMORA_POR_FILA_MS, tipo: CANDIDATURA, datos: { avisoId, n } }] };
  }
  const ciudad = elegir(CIUDADES, azar);
  const id = `p-c-${avisoId}-${n}`;
  const persona: Persona = {
    id,
    nombre: NOMBRE_PENDIENTE,
    puesto: aviso.puesto,
    empresaId: null,
    ubicacion: ciudad.valor,
    candidatura: { avisoId, empresaId: aviso.empresaId, llegoEn: evento.en },
  };
  const recibidos = aviso.recibidos + 1;
  const completo = recibidos >= aviso.esperados;
  const actualizado: Aviso = { ...aviso, recibidos, estado: completo ? 'cerrado' : 'abierto' };
  const empresa = mundo.empresas[aviso.empresaId];
  const nuevos: NuevoEvento[] = [{ en: evento.en + ESPERA_MAXIMA_DEL_CANDIDATO_DIAS * DIA, tipo: CANDIDATO_SE_VA, datos: { personaId: id } }];
  let azarFinal = ciudad.azar;
  if (!completo) {
    const comprimido = mundo.fase === 'induccion';
    const [min, max] = comprimido ? ENTRE_INDUCCION_MS : ENTRE_MS;
    const s = enteroEntre(azarFinal, min, max);
    azarFinal = s.azar;
    nuevos.push({ en: evento.en + s.valor, tipo: CANDIDATURA, datos: { avisoId, n: n + 1 } });
  }
  return {
    mundo: pedirAlta(
      { ...mundo, personas: { ...mundo.personas, [id]: persona }, avisos: { ...avisosDe(mundo), [avisoId]: actualizado } },
      { personaId: id, perfil: { puesto: aviso.puesto, empresa: empresa?.nombre ?? 'la empresa', rubro: empresa?.rubro ?? '', lugar: `latitud ${ciudad.valor.latitudGrados}°, longitud ${ciudad.valor.longitudGrados}° (${ciudad.valor.tipo})`, mercado: mercadoLaboral(mundo, aviso.puesto) } },
    ),
    azar: azarFinal,
    nuevos,
    salidas: [{ tipo: 'candidato-nuevo', datos: { empresaId: aviso.empresaId, avisoId, personaId: id } }],
  };
};

const cerrarAviso = (mundo: DatosMundo, avisoId: string): DatosMundo => {
  const avisos = avisosDe(mundo);
  const a = avisos[avisoId];
  return a && a.estado === 'abierto' ? { ...mundo, avisos: { ...avisos, [avisoId]: { ...a, estado: 'cerrado' } } } : mundo;
};

/** El aviso cumplió su plazo: se cierra y no llegan más candidatos. Los que ya llegaron siguen esperando respuesta. */
export const manejadorAvisoVence: Manejador<DatosMundo> = ({ mundo, evento, azar }) => ({ mundo: cerrarAviso(mundo, (evento.datos as { avisoId: string }).avisoId), azar });

/** Un candidato que no recibió respuesta en unos días se fue a otro trabajo: desaparece de la lista (si ya lo contrataron o lo descartaron, no pasa nada). */
export const manejadorCandidatoSeVa: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { personaId } = evento.datos as { personaId: string };
  const p = mundo.personas[personaId];
  if (!p?.candidatura) return { mundo, azar };
  const personas = Object.fromEntries(Object.entries(mundo.personas).filter(([id]) => id !== personaId));
  const sinCandidatos = !Object.values(personas).some((q) => q.candidatura?.avisoId === p.candidatura!.avisoId);
  const aviso = avisosDe(mundo)[p.candidatura.avisoId];
  const cerrado = aviso && sinCandidatos && aviso.estado === 'abierto' && aviso.recibidos >= aviso.esperados ? cerrarAviso({ ...mundo, personas }, aviso.id) : { ...mundo, personas };
  return { mundo: cerrado, azar };
};

export class PersonalInvalido extends Error {
  constructor(mensaje: string) {
    super(mensaje);
    this.name = 'PersonalInvalido';
  }
}

/**
 * Contrata a un candidato: pasa a trabajar en la empresa, su sueldo entra al gasto mensual y
 * el aviso de donde salió se cierra (los demás candidatos de ese aviso quedan descartados).
 */
export function contratar(nucleo: Nucleo, empresaId: string, candidatoId: string, ahoraMs: number = nucleo.avanzadoHasta): { readonly nucleo: Nucleo; readonly sueldo: number } {
  const c = nucleo.mundo.personas[candidatoId];
  const empresa = nucleo.mundo.empresas[empresaId];
  if (!empresa || empresa.duenoUid === null) throw new PersonalInvalido('Esa empresa no puede contratar.');
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) throw new PersonalInvalido('Ese candidato no existe.');
  const recientes = (nucleo.mundo.contrataciones ?? []).filter((t) => t > ahoraMs - SEMANA_MS);
  if (recientes.length >= MAX_CONTRATACIONES_POR_SEMANA) throw new PersonalInvalido('Ya se contrató a demasiada gente esta semana.');
  const { avisoId, sueldoPedido } = c.candidatura;
  if (sueldoPedido === undefined) throw new PersonalInvalido('Ese candidato todavía no terminó de presentarse.');
  const gastoConElNuevo = gastoMensual(empresa.finanzas) + sueldoPedido;
  if (empresa.finanzas.caja < gastoConElNuevo * MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR) {
    throw new PersonalInvalido(`La caja no alcanza para sumar ese sueldo: hay ${Math.round(empresa.finanzas.caja)} y un mes de gastos con esa persona sería ${Math.round(gastoConElNuevo)}.`);
  }
  const { candidatura: _quitada, ...sinCandidatura } = c;
  void _quitada;
  const contratado: Persona = { ...sinCandidatura, empresaId };
  const personas: Record<string, Persona> = {};
  for (const [id, p] of Object.entries(nucleo.mundo.personas)) {
    if (id !== candidatoId && p.candidatura?.avisoId === avisoId) continue; // descartado: otro candidato del mismo aviso
    personas[id] = id === candidatoId ? contratado : p;
  }
  const avisos = avisosDe(nucleo.mundo);
  const aviso = avisos[avisoId];
  return {
    nucleo: {
      ...nucleo,
      mundo: pedirAlta(
        {
          ...nucleo.mundo,
          personas,
          contrataciones: [...recientes, ahoraMs],
          avisos: aviso ? { ...avisos, [avisoId]: { ...aviso, estado: 'cerrado' } } : avisos,
          empresas: {
            ...nucleo.mundo.empresas,
            [empresaId]: { ...empresa, finanzas: { ...empresa.finanzas, sueldos: [...empresa.finanzas.sueldos, { id: candidatoId, mensual: sueldoPedido }] } },
          },
        },
        { personaId: candidatoId, nombre: contratado.nombre, trataCon: empresaId, ...(contratado.puesto ? areaDelRol(contratado.puesto, empresa.nombre, empresa.rubro) : {}) }, // su relación inicial con la empresa y lo que le importa por su puesto
      ),
    },
    sueldo: sueldoPedido,
  };
}

/**
 * (propuesta) Descarta a un candidato que no convence: desaparece de la lista y no cuesta nada. El aviso
 * sigue abierto con los demás; si ya llegaron todos y no queda ninguno, el aviso se cierra para poder publicar otro.
 */
export function descartarCandidato(nucleo: Nucleo, empresaId: string, candidatoId: string): Nucleo {
  const c = nucleo.mundo.personas[candidatoId];
  const empresa = nucleo.mundo.empresas[empresaId];
  if (!empresa || empresa.duenoUid === null) throw new PersonalInvalido('Esa empresa no puede descartar candidatos.');
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) throw new PersonalInvalido('Ese candidato no existe.');
  const { avisoId } = c.candidatura;
  const personas = Object.fromEntries(Object.entries(nucleo.mundo.personas).filter(([id]) => id !== candidatoId));
  const avisos = avisosDe(nucleo.mundo);
  const aviso = avisos[avisoId];
  const quedan = Object.values(personas).some((p) => p.candidatura?.avisoId === avisoId);
  const cerrar = aviso && aviso.estado === 'abierto' && aviso.recibidos >= aviso.esperados && !quedan;
  return {
    ...nucleo,
    mundo: { ...nucleo.mundo, personas, avisos: cerrar ? { ...avisos, [avisoId]: { ...aviso, estado: 'cerrado' } } : avisos },
  };
}

/** (propuesta) Al despedir se paga un mes de sueldo de indemnización, en el acto. */
export const MESES_DE_INDEMNIZACION = 1;

/**
 * Despide a una persona del equipo: deja de cobrar, se le paga la indemnización de la caja y
 * queda independiente. Cómo vive el despido (y qué pasa con su relación con el dueño) lo decide ella, no una cuenta del motor.
 */
export function despedir(
  nucleo: Nucleo,
  empresaId: string,
  personaId: string,
): { readonly nucleo: Nucleo; readonly indemnizacion: number; readonly movimientos: readonly Movimiento[] } {
  const p = nucleo.mundo.personas[personaId];
  const empresa = nucleo.mundo.empresas[empresaId];
  if (!empresa || empresa.duenoUid === null) throw new PersonalInvalido('Esa empresa no puede despedir.');
  if (!p || p.empresaId !== empresaId) throw new PersonalInvalido('Esa persona no trabaja en tu empresa.');
  const sueldo = empresa.finanzas.sueldos.find((s) => s.id === personaId)?.mensual ?? 0;
  const indemnizacion = sueldo * MESES_DE_INDEMNIZACION;
  const salida: Persona = { ...p, empresaId: null };
  const movimientos: readonly Movimiento[] = indemnizacion > 0 ? [{ concepto: 'indemnizacion', monto: -indemnizacion, persona: personaId }] : [];
  return {
    nucleo: {
      ...nucleo,
      mundo: registrarMovimientos(
        {
          ...nucleo.mundo,
          personas: { ...nucleo.mundo.personas, [personaId]: salida },
          empresas: {
            ...nucleo.mundo.empresas,
            [empresaId]: {
              ...empresa,
              finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja - indemnizacion, sueldos: empresa.finanzas.sueldos.filter((s) => s.id !== personaId) },
            },
          },
        },
        { empresaId, idBase: `despido:${personaId}:${nucleo.avanzadoHasta}`, enMs: nucleo.avanzadoHasta },
        movimientos,
      ),
    },
    indemnizacion,
    movimientos,
  };
}

/**
 * Despedir lo decide un miembro despertado (a pedido de su jefe o jefa, o por su cuenta). El motor valida: que quien decide sea
 * de la empresa, que no sea a sí mismo y que la persona a despedir trabaje ahí; la indemnización sale de la caja en el acto.
 * Es irreversible: si conviene consultarlo antes con el jefe o la jefa lo decide quien lo propone, no una regla del motor.
 */
export function despedirDespierto(nucleo: Nucleo, empresaId: string, decisorId: string, personaId: string): ResultadoDeDecision {
  if (!puedeActuarEn(nucleo.mundo, decisorId, empresaId)) return sinCambios(nucleo, 'Ese miembro no es de la empresa.');
  if (decisorId === personaId) return sinCambios(nucleo, 'No podés despedirte a vos mismo.');
  const p = nucleo.mundo.personas[personaId];
  if (!p || p.candidatura) return sinCambios(nucleo, 'Esa persona no trabaja en la empresa.');
  try {
    const d = despedir(nucleo, empresaId, personaId);
    return {
      nucleo: d.nucleo,
      salidas: [
        ...(d.movimientos.length ? [{ tipo: 'movimientos', datos: { empresaId, enMs: nucleo.avanzadoHasta, movimientos: d.movimientos } }] : []),
        { tipo: 'despido', datos: { empresaId, personaId, estado: 'despedido', texto: `Se despidió a ${p.nombre} (${p.puesto ?? 'sin puesto'}); se le pagó una indemnización de ${d.indemnizacion}.` } },
      ],
      aplicada: true,
    };
  } catch (e) {
    if (e instanceof PersonalInvalido) return sinCambios(nucleo, e.message);
    throw e;
  }
}

/** Los candidatos de la empresa que todavía esperan respuesta. */
export const candidatosDe = (mundo: DatosMundo, empresaId: string): readonly Persona[] =>
  Object.values(mundo.personas)
    .filter((p) => p.candidatura?.empresaId === empresaId && p.candidatura.sueldoPedido !== undefined) // hasta que no termina de presentarse (lo crea el proveedor) todavía no llegó
    .sort((a, b) => a.id.localeCompare(b.id));

const sinCambios = (nucleo: Nucleo, motivo: string): ResultadoDeDecision => ({ nucleo, salidas: [], aplicada: false, motivo });

/**
 * Contratar o descartar lo decide un miembro despertado (como persona: lo resuelve, lo consulta o lo pasa). El motor solo valida
 * que el miembro sea de la empresa y que el candidato siga ahí, y mantiene los topes duros. La IA propone, el motor dispone.
 */
export function contratarDespierto(nucleo: Nucleo, empresaId: string, personaId: string, candidatoId: string, ahoraMs: number): ResultadoDeDecision {
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return sinCambios(nucleo, 'Ese miembro no es de la empresa.');
  try {
    const c = contratar(nucleo, empresaId, candidatoId, ahoraMs);
    return { nucleo: c.nucleo, salidas: [{ tipo: 'contratacion', datos: { empresaId, personaId: candidatoId, sueldo: c.sueldo, texto: `Se contrató a ${nucleo.mundo.personas[candidatoId]?.nombre ?? 'un candidato'} como ${nucleo.mundo.personas[candidatoId]?.puesto ?? 'miembro'}.` } }], aplicada: true };
  } catch (e) {
    if (e instanceof PersonalInvalido) return sinCambios(nucleo, e.message);
    throw e;
  }
}

export function descartarDespierto(nucleo: Nucleo, empresaId: string, personaId: string, candidatoId: string): ResultadoDeDecision {
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return sinCambios(nucleo, 'Ese miembro no es de la empresa.');
  try {
    return { nucleo: descartarCandidato(nucleo, empresaId, candidatoId), salidas: [{ tipo: 'candidato-descartado', datos: { empresaId, avisoId: nucleo.mundo.personas[candidatoId]?.candidatura?.avisoId ?? '' } }], aplicada: true };
  } catch (e) {
    if (e instanceof PersonalInvalido) return sinCambios(nucleo, e.message);
    throw e;
  }
}

/** El informe sobre un candidato lo escribe un miembro despertado con sus palabras. El motor valida: que sea de la empresa, que el candidato exista y no tenga ya uno, y un largo razonable. */
export const LARGO_MAXIMO_DEL_INFORME = 600;
export function informeDespierto(nucleo: Nucleo, empresaId: string, personaId: string, candidatoId: string, texto: string): ResultadoDeDecision {
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return sinCambios(nucleo, 'Ese miembro no es de la empresa.');
  const c = nucleo.mundo.personas[candidatoId];
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) return sinCambios(nucleo, 'Ese candidato no existe.');
  if (c.candidatura.informe !== undefined) return sinCambios(nucleo, 'Ese candidato ya tiene un informe.');
  const limpio = texto.replace(/\s+/g, ' ').trim().slice(0, LARGO_MAXIMO_DEL_INFORME);
  if (limpio.length < 10) return sinCambios(nucleo, 'El informe quedó vacío.');
  const guardado = guardarInforme(nucleo, candidatoId, limpio);
  return { nucleo: guardado, salidas: [], aplicada: guardado !== nucleo };
}

/** Publicar un aviso lo decide un miembro despertado. El motor valida lo de siempre (puesto razonable, un aviso por puesto, tope de avisos). */
export function publicarAvisoDespierto(nucleo: Nucleo, empresaId: string, personaId: string, puesto: string, ahoraMs: number): ResultadoDeDecision {
  if (!puedeActuarEn(nucleo.mundo, personaId, empresaId)) return sinCambios(nucleo, 'Ese miembro no es de la empresa.');
  try {
    const p = publicarAviso(nucleo, empresaId, puesto, ahoraMs);
    return { nucleo: p.nucleo, salidas: [{ tipo: 'aviso-publicado', datos: { empresaId, avisoId: p.avisoId, texto: `Se publicó un aviso para ${puesto.trim()}.` } }], aplicada: true };
  } catch (e) {
    if (e instanceof AvisoInvalido) return sinCambios(nucleo, e.message);
    throw e;
  }
}
