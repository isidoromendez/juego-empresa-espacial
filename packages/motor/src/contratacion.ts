/**
 * Contratación (etapa 5.1): el dueño publica un aviso para un puesto y el motor programa
 * la llegada de 3 candidatos con el tiempo. Los candidatos son personas sin empresa, con
 * rasgos y defectos ocultos como cualquier otra. Todo puro: el azar y la hora entran por parámetro.
 * Los números (cuántos, cuándo, cuánto piden) son propuestas.
 */
import { type Manejador, type NuevoEvento, agendar } from './agenda.js';
import { type EstadoAzar, enteroEntre, siguiente } from '@light-delay/comun';
import { type Movimiento, PARAMETROS_ECONOMIA } from './economia.js';
import type { Ubicacion } from './espacio.js';
import type { Aviso, DatosMundo, Nucleo, Persona } from './nucleo.js';
import { RELACION_INICIAL, ajustarRelacion, generarDefectos, generarRasgos } from '@light-delay/personas';

export const CANDIDATURA = 'candidatura';

/** (propuesta) Puestos que se pueden publicar. */
export const PUESTOS_CONTRATABLES = ['Piloto', 'Mecánico', 'Gerente de operaciones'] as const;
export const CANDIDATOS_POR_AVISO = 3;

const MIN = 60_000;
const HORA = 60 * MIN;
/** (propuesta) El primero llega entre 30 y 90 minutos; cada otro, entre 2 y 10 horas después del anterior. */
const PRIMERO_MS = [30 * MIN, 90 * MIN] as const;
const ENTRE_MS = [2 * HORA, 10 * HORA] as const;
/** (propuesta) En la primera sesión los candidatos llegan en minutos: el primero entre 1 y 2, los otros entre 1 y 2 después. */
const PRIMERO_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;
const ENTRE_INDUCCION_MS = [1 * MIN, 2 * MIN] as const;

const NOMBRES = ['Valentina', 'Joaquín', 'Camila', 'Mateo', 'Sofía', 'Nicolás', 'Julieta', 'Facundo', 'Renata', 'Ignacio', 'Mariana', 'Santiago'];
const APELLIDOS = ['Ferreyra', 'Quiroga', 'Salas', 'Benítez', 'Lombardi', 'Paz', 'Domínguez', 'Ibarra', 'Castro', 'Vega', 'Moreno', 'Sosa'];
const CIUDADES: readonly Ubicacion[] = [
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
  if (!(PUESTOS_CONTRATABLES as readonly string[]).includes(puesto)) throw new AvisoInvalido('Ese puesto no está disponible.');
  const avisos = avisosDe(nucleo.mundo);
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

/** Llega un candidato: se sortean nombre, lugar, rasgos, defectos ocultos y el sueldo que pide. */
export const manejadorCandidatura: Manejador<DatosMundo> = ({ mundo, evento, azar }) => {
  const { avisoId, n } = evento.datos as { avisoId: string; n: number };
  const aviso = avisosDe(mundo)[avisoId];
  if (!aviso || aviso.estado !== 'abierto') return { mundo, azar }; // el aviso ya no existe o se cerró
  const nombre = elegir(NOMBRES, azar);
  const apellido = elegir(APELLIDOS, nombre.azar);
  const ciudad = elegir(CIUDADES, apellido.azar);
  const rasgos = generarRasgos(ciudad.azar);
  const defectos = generarDefectos(rasgos.azar);
  const factor = siguiente(defectos.azar);
  // Pide entre 90 % y 130 % del sueldo común, redondeado a 100.
  const sueldoPedido = Math.round((PARAMETROS_ECONOMIA.sueldoComun * (0.9 + factor.valor * 0.4)) / 100) * 100;
  const id = `p-c-${avisoId}-${n}`;
  const persona: Persona = {
    id,
    nombre: `${nombre.valor} ${apellido.valor}`,
    puesto: aviso.puesto,
    empresaId: null,
    ubicacion: ciudad.valor,
    rasgos: rasgos.rasgos,
    defectos: defectos.defectos,
    relaciones: {},
    candidatura: { avisoId, empresaId: aviso.empresaId, sueldoPedido },
  };
  const recibidos = aviso.recibidos + 1;
  const actualizado: Aviso = { ...aviso, recibidos, estado: recibidos >= aviso.esperados ? 'cerrado' : 'abierto' };
  return {
    mundo: { ...mundo, personas: { ...mundo.personas, [id]: persona }, avisos: { ...avisosDe(mundo), [avisoId]: actualizado } },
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
export function contratar(nucleo: Nucleo, empresaId: string, candidatoId: string): { readonly nucleo: Nucleo; readonly sueldo: number } {
  const c = nucleo.mundo.personas[candidatoId];
  const empresa = nucleo.mundo.empresas[empresaId];
  if (!empresa || empresa.duenoUid === null) throw new PersonalInvalido('Esa empresa no puede contratar.');
  if (!c?.candidatura || c.candidatura.empresaId !== empresaId) throw new PersonalInvalido('Ese candidato no existe.');
  const { avisoId, sueldoPedido } = c.candidatura;
  const { candidatura: _quitada, ...sinCandidatura } = c;
  void _quitada;
  const contratado: Persona = { ...sinCandidatura, empresaId, relaciones: { [empresaId]: RELACION_INICIAL } };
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
      mundo: {
        ...nucleo.mundo,
        personas,
        avisos: aviso ? { ...avisos, [avisoId]: { ...aviso, estado: 'cerrado' } } : avisos,
        empresas: {
          ...nucleo.mundo.empresas,
          [empresaId]: { ...empresa, finanzas: { ...empresa.finanzas, sueldos: [...empresa.finanzas.sueldos, { id: candidatoId, mensual: sueldoPedido }] } },
        },
      },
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
 * queda independiente, con la relación resentida (un roce más y algo menos de confianza).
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
  const relacion = ajustarRelacion(p.relaciones[empresaId] ?? RELACION_INICIAL, { roces: 0.1, confianza: -0.1 });
  const salida: Persona = { ...p, empresaId: null, relaciones: { ...p.relaciones, [empresaId]: relacion } };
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
