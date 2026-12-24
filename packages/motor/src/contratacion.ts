/**
 * Contratación (etapa 5.1): el dueño publica un aviso para un puesto y el motor programa
 * la llegada de 3 candidatos con el tiempo. Los candidatos son personas sin empresa, con
 * rasgos y defectos ocultos como cualquier otra. Todo puro: el azar y la hora entran por parámetro.
 * Los números (cuántos, cuándo, cuánto piden) son propuestas.
 */
import { type Manejador, type NuevoEvento, agendar } from './agenda.js';
import { type EstadoAzar, enteroEntre, siguiente } from '@light-delay/comun';
import { type Movimiento, PARAMETROS_ECONOMIA } from './economia.js';
import type { Aviso, DatosMundo, Nucleo, Persona } from './nucleo.js';
import { areaDelRol, pedirAlta } from './altas.js';
import { LARGO_MAXIMO_DE_PUESTO, MAX_AVISOS_ABIERTOS_POR_EMPRESA, MAX_CONTRATACIONES_POR_SEMANA } from '@light-delay/contrato';
import type { ResultadoDeDecision } from './operaciones.js';
import { puedeActuarEn } from './operaciones.js';

export const CANDIDATURA = 'candidatura';

/** (propuesta) Puestos que la app ofrece mientras haya botones; el motor acepta cualquier puesto razonable: qué puestos tiene cada rubro lo deciden RRHH y el dueño hablando. */
export const PUESTOS_CONTRATABLES = ['Piloto', 'Mecánico', 'Gerente de operaciones'] as const;
const SEMANA_MS = 7 * 24 * 3_600_000;

/** Un puesto es un texto corto y legible: letras, números, espacios y signos simples. */
export const esPuestoValido = (puesto: string): boolean => puesto.trim().length >= 2 && puesto.length <= LARGO_MAXIMO_DE_PUESTO && /^[\p{L}\p{N} .,'\-/]+$/u.test(puesto.trim());
export const CANDIDATOS_POR_AVISO = 3;

const MIN = 60_000;
const HORA = 60 * MIN;
/** (propuesta) El primero llega entre 30 y 90 minutos; cada otro, entre 2 y 10 horas después del anterior. */
const PRIMERO_MS = [30 * MIN, 90 * MIN] as const;
const ENTRE_MS = [2 * HORA, 10 * HORA] as const;
/** (propuesta) En la primera sesión los candidatos llegan en minutos: el primero entre 1 y 2, los otros entre 1 y 2 después. */
const PRIMERO_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;
const ENTRE_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;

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
  let azar: EstadoAzar = nucleo.azar;
  let en = ahoraMs;
  const eventos: NuevoEvento[] = [];
  for (let i = 0; i < CANDIDATOS_POR_AVISO; i++) {
    const comprimido = nucleo.mundo.fase === 'induccion';
    const [min, max] = i === 0 ? (comprimido ? PRIMERO_INDUCCION_MS : PRIMERO_MS) : comprimido ? ENTRE_INDUCCION_MS : ENTRE_MS;
    const s = enteroEntre(azar, min, max);
    azar = s.azar;
    en += s.valor;
    eventos.push({ en, tipo: CANDIDATURA, datos: { avisoId, n: i + 1 } });
  }
  const aviso: Aviso = { id: avisoId, empresaId, puesto, publicadoEn: ahoraMs, esperados: CANDIDATOS_POR_AVISO, recibidos: 0, estado: 'abierto' };
  const publicado: Nucleo = { ...nucleo, azar, mundo: { ...nucleo.mundo, avisos: { ...avisos, [avisoId]: aviso } } };
  return { nucleo: agendar(publicado, eventos), avisoId };
}

const elegir = <T>(lista: readonly T[], azar: EstadoAzar): { valor: T; azar: EstadoAzar } => {
  const s = enteroEntre(azar, 0, lista.length - 1);
  return { valor: lista[s.valor]!, azar: s.azar };
};

/** Mientras el proveedor de personas no lo da de alta, el candidato todavía no tiene nombre: lo inventa el proveedor al nacer (N1). */
export const NOMBRE_PENDIENTE = 'Candidato nuevo';

/** Llega un candidato: se sortean el lugar y el sueldo que pide (el sueldo pasa a proponerlo él en N2); su nombre, historia, rasgos y defectos los crea el proveedor de personas al darlo de alta. */
export const manejadorCandidatura: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { avisoId, n } = evento.datos as { avisoId: string; n: number };
  const aviso = avisosDe(mundo)[avisoId];
  if (!aviso || aviso.estado !== 'abierto') return { mundo, azar }; // el aviso ya no existe o se cerró
  const ciudad = elegir(CIUDADES, azar);
  const factor = siguiente(ciudad.azar);
  // Pide entre 90 % y 130 % del sueldo común, redondeado a 100.
  const sueldoPedido = Math.round((PARAMETROS_ECONOMIA.sueldoComun * (0.9 + factor.valor * 0.4)) / 100) * 100;
  const id = `p-c-${avisoId}-${n}`;
  const persona: Persona = {
    id,
    nombre: NOMBRE_PENDIENTE,
    puesto: aviso.puesto,
    empresaId: null,
    ubicacion: ciudad.valor,
    candidatura: { avisoId, empresaId: aviso.empresaId, sueldoPedido },
  };
  const recibidos = aviso.recibidos + 1;
  const actualizado: Aviso = { ...aviso, recibidos, estado: recibidos >= aviso.esperados ? 'cerrado' : 'abierto' };
  return {
    mundo: pedirAlta({ ...mundo, personas: { ...mundo.personas, [id]: persona }, avisos: { ...avisosDe(mundo), [avisoId]: actualizado } }, { personaId: id, perfil: { puesto: aviso.puesto, empresa: mundo.empresas[aviso.empresaId]?.nombre ?? 'la empresa', rubro: mundo.empresas[aviso.empresaId]?.rubro ?? '', lugar: `latitud ${ciudad.valor.latitudGrados}°, longitud ${ciudad.valor.longitudGrados}° (${ciudad.valor.tipo})` } }),
    azar: factor.azar,
    salidas: [{ tipo: 'candidato-nuevo', datos: { empresaId: aviso.empresaId, avisoId, personaId: id } }],
  };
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
  const movimientos: readonly Movimiento[] = indemnizacion > 0 ? [{ concepto: 'indemnizacion', monto: -indemnizacion }] : [];
  return {
    nucleo: {
      ...nucleo,
      mundo: {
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
    },
    indemnizacion,
    movimientos,
  };
}

/** Los candidatos de la empresa que todavía esperan respuesta. */
export const candidatosDe = (mundo: DatosMundo, empresaId: string): readonly Persona[] =>
  Object.values(mundo.personas)
    .filter((p) => p.candidatura?.empresaId === empresaId)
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
