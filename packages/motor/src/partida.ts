/**
 * Partida nueva: el mundo inicial con contenido hecho a mano (sin IA todavía).
 * Una empresa del jugador con una nave chica alquilada y una persona de
 * confianza, más dos empresas simuladas. Es una función pura: la semilla, la
 * hora y el dueño entran por parámetros, así la misma entrada da el mismo mundo.
 */
import { PARAMETROS_ECONOMIA, elegirDiaDePagoSueldos } from './economia.js';
import { type Estado } from './agenda.js';
import type { Ubicacion } from './espacio.js';
import { type Ecosistema, ecosistemaPorDefecto } from './ecosistema.js';
import { BASE_SELENE, PUERTO_ESPACIAL } from './lugares.js';
import { asegurarAgenda } from './mundo.js';
import { interesDeArea } from './altas.js';
import { type AltaPendiente, type DatosMundo, type Empresa, type Nucleo, type Persona, RRHH_DEL_JUGADOR, crearNucleoVacio, nuevaEmpresa } from './nucleo.js';
import { siguienteMatricula } from './matricula.js';

export interface ParametrosPartida {
  readonly semilla: number;
  readonly ahoraMs: number;
  readonly duenoUid: string;
  readonly nombreEmpresa: string;
  /** Libre: la logística es solo un ejemplo. */
  readonly rubro: string;
  /** Primera sesión (propuesta 8.1): sin piloto todavía, con el primer envío ya esperando y los candidatos en minutos. */
  readonly induccion?: boolean;
  /** Nombres del ecosistema (los pone la IA); si falta, salen de una lista por semilla. */
  readonly ecosistema?: Ecosistema;
}

export { BASE_SELENE } from './lugares.js';
const KOUROU = PUERTO_ESPACIAL;

interface Semilla {
  readonly id: string;
  readonly nombre: string;
  readonly puesto: string;
  readonly ubicacion?: Ubicacion;
}

/** Tomás Aguirre es el gerente de operaciones de la empresa del jugador desde el inicio. Mantiene su id `p-orbital` por su canal. */
const GERENTE_DEL_JUGADOR: Semilla = { id: 'p-orbital', nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones' };
/** Orbital Sur: empresa simulada sin gente propia, otra empresa del mundo. */
const ORBITAL_SUR = { id: 'e-orbital', rubro: 'transporte orbital' } as const;

const PERSONA_DEL_JUGADOR: Semilla = { id: 'p-piloto', nombre: 'Lucía Pereyra', puesto: 'Piloto' };

const SIMULADAS: readonly { readonly empresa: Omit<Empresa, 'finanzas'>; readonly persona: Semilla }[] = [
  {
    empresa: { id: 'e-selene', nombre: 'Selene Minerales', rubro: 'minería lunar', duenoUid: null },
    persona: { id: 'p-selene', nombre: 'Hana Okafor', puesto: 'Jefa de planta', ubicacion: BASE_SELENE },
  },
];

export const EMPRESA_DEL_JUGADOR = 'e-jugador';

export function crearPartida(p: ParametrosPartida): Nucleo {
  const azar = crearNucleoVacio(p.semilla, p.ahoraMs).azar;
  const personas: Record<string, Persona> = {};

  const altas: AltaPendiente[] = [];
  const nuevaPersona = (s: Semilla, empresaId: string): Persona => {
    altas.push({ personaId: s.id, nombre: s.nombre, trataCon: empresaId, ...(empresaId === EMPRESA_DEL_JUGADOR ? { area: interesDeArea(s.puesto, p.nombreEmpresa) } : {}) });
    return { id: s.id, nombre: s.nombre, puesto: s.puesto, empresaId, ubicacion: s.ubicacion ?? KOUROU };
  };

  const base = nuevaEmpresa(EMPRESA_DEL_JUGADOR, p.nombreEmpresa, p.rubro, p.duenoUid);
  const empresaJugador: Empresa = {
    ...base,
    finanzas: {
      ...elegirDiaDePagoSueldos(base.finanzas, 1),
      sueldos: [
        ...(p.induccion ? [] : [{ id: PERSONA_DEL_JUGADOR.id, mensual: PARAMETROS_ECONOMIA.sueldoComun }]),
        { id: RRHH_DEL_JUGADOR.id, mensual: RRHH_DEL_JUGADOR.sueldoMensual },
        { id: GERENTE_DEL_JUGADOR.id, mensual: PARAMETROS_ECONOMIA.sueldoComun },
      ],
      alquileres: [{ id: 'a-nave', mensual: PARAMETROS_ECONOMIA.alquilerNaveChica }],
    },
  };
  if (!p.induccion) personas[PERSONA_DEL_JUGADOR.id] = nuevaPersona(PERSONA_DEL_JUGADOR, EMPRESA_DEL_JUGADOR);
  personas[GERENTE_DEL_JUGADOR.id] = nuevaPersona(GERENTE_DEL_JUGADOR, EMPRESA_DEL_JUGADOR);
  // Marina Soler: sus rasgos son fijos (el informe depende de lo buena que sea en su trabajo).
  personas[RRHH_DEL_JUGADOR.id] = { id: RRHH_DEL_JUGADOR.id, nombre: RRHH_DEL_JUGADOR.nombre, puesto: RRHH_DEL_JUGADOR.puesto, empresaId: EMPRESA_DEL_JUGADOR, ubicacion: KOUROU };
  altas.push({ personaId: RRHH_DEL_JUGADOR.id, nombre: RRHH_DEL_JUGADOR.nombre, rasgos: RRHH_DEL_JUGADOR.rasgos, defectos: [], trataCon: EMPRESA_DEL_JUGADOR, area: interesDeArea(RRHH_DEL_JUGADOR.puesto, p.nombreEmpresa) });

  const ecoNombres = p.ecosistema ?? ecosistemaPorDefecto(p.semilla);
  const empresas: Record<string, Empresa> = {
    [EMPRESA_DEL_JUGADOR]: empresaJugador,
    [ORBITAL_SUR.id]: nuevaEmpresa(ORBITAL_SUR.id, ecoNombres.orbital, ORBITAL_SUR.rubro, null),
  };
  const eco = ecoNombres;
  for (const s of SIMULADAS) {
    empresas[s.empresa.id] = nuevaEmpresa(s.empresa.id, eco.selene.empresa, s.empresa.rubro, null);
    personas[s.persona.id] = nuevaPersona({ ...s.persona, nombre: eco.selene.jefa }, s.empresa.id);
  }

  const mat = siguienteMatricula(0, 'LN', 'CG');
  const mundo: DatosMundo = {
    empresas,
    personas,
    activos: {
      'a-nave': {
        id: 'a-nave',
        empresaId: EMPRESA_DEL_JUGADOR,
        matricula: mat.matricula,
        modelo: 'Nave chica (alquilada)',
        estado: 'en-tierra',
        ubicacion: KOUROU,
        trayectoria: null,
      },
    },
    contadorMatriculas: mat.contador,
    altasPendientes: altas,
    ...(p.induccion ? { fase: 'induccion' as const } : {}),
  };
  const inicial: Estado<DatosMundo> = crearNucleoVacio(p.semilla, p.ahoraMs);
  return asegurarAgenda({ ...inicial, azar, mundo });
}
