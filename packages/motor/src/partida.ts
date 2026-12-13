/**
 * Partida nueva: el mundo inicial con contenido hecho a mano (sin IA todavía).
 * Una empresa del jugador con una nave chica alquilada y una persona de
 * confianza, más dos empresas simuladas. Es una función pura: la semilla, la
 * hora y el dueño entran por parámetros, así la misma entrada da el mismo mundo.
 */
import { PARAMETROS_ECONOMIA, elegirDiaDePagoSueldos } from './economia.js';
import { type Estado } from './agenda.js';
import type { Ubicacion } from './espacio.js';
import { asegurarAgenda } from './mundo.js';
import { type DatosMundo, type Empresa, type Nucleo, type Persona, RRHH_DEL_JUGADOR, crearNucleoVacio, nuevaEmpresa } from './nucleo.js';
import { RELACION_INICIAL, generarDefectos, generarRasgos, siguienteMatricula } from './personas.js';

export interface ParametrosPartida {
  readonly semilla: number;
  readonly ahoraMs: number;
  readonly duenoUid: string;
  readonly nombreEmpresa: string;
  /** Libre: la logística es solo un ejemplo. */
  readonly rubro: string;
}

/** Puerto espacial de partida: Kourou (Guayana Francesa). Contenido a mano, cambiable. */
const KOUROU = { tipo: 'tierra', latitudGrados: 5.2, longitudGrados: -52.8 } as const;

/** Base de Selene Minerales, en el Mare Tranquillitatis (lado visible de la Luna). Contenido a mano, cambiable. */
export const BASE_SELENE = { tipo: 'luna', latitudGrados: 8.5, longitudGrados: 31.4 } as const;

interface Semilla {
  readonly id: string;
  readonly nombre: string;
  readonly puesto: string;
  readonly ubicacion?: Ubicacion;
}

const PERSONA_DEL_JUGADOR: Semilla = { id: 'p-piloto', nombre: 'Lucía Pereyra', puesto: 'Piloto' };

const SIMULADAS: readonly { readonly empresa: Omit<Empresa, 'finanzas'>; readonly persona: Semilla }[] = [
  {
    empresa: { id: 'e-orbital', nombre: 'Orbital Sur', rubro: 'transporte orbital', duenoUid: null },
    persona: { id: 'p-orbital', nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones' },
  },
  {
    empresa: { id: 'e-selene', nombre: 'Selene Minerales', rubro: 'minería lunar', duenoUid: null },
    persona: { id: 'p-selene', nombre: 'Hana Okafor', puesto: 'Jefa de planta', ubicacion: BASE_SELENE },
  },
];

export const EMPRESA_DEL_JUGADOR = 'e-jugador';

export function crearPartida(p: ParametrosPartida): Nucleo {
  let azar = crearNucleoVacio(p.semilla, p.ahoraMs).azar;
  const personas: Record<string, Persona> = {};

  const nuevaPersona = (s: Semilla, empresaId: string): Persona => {
    const r = generarRasgos(azar);
    const d = generarDefectos(r.azar);
    azar = d.azar;
    return {
      id: s.id,
      nombre: s.nombre,
      puesto: s.puesto,
      empresaId,
      ubicacion: s.ubicacion ?? KOUROU,
      rasgos: r.rasgos,
      defectos: d.defectos,
      relaciones: { [empresaId]: RELACION_INICIAL },
    };
  };

  const base = nuevaEmpresa(EMPRESA_DEL_JUGADOR, p.nombreEmpresa, p.rubro, p.duenoUid);
  const empresaJugador: Empresa = {
    ...base,
    finanzas: {
      ...elegirDiaDePagoSueldos(base.finanzas, 1),
      sueldos: [
        { id: PERSONA_DEL_JUGADOR.id, mensual: PARAMETROS_ECONOMIA.sueldoComun },
        { id: RRHH_DEL_JUGADOR.id, mensual: RRHH_DEL_JUGADOR.sueldoMensual },
      ],
      alquileres: [{ id: 'a-nave', mensual: PARAMETROS_ECONOMIA.alquilerNaveChica }],
    },
  };
  personas[PERSONA_DEL_JUGADOR.id] = nuevaPersona(PERSONA_DEL_JUGADOR, EMPRESA_DEL_JUGADOR);
  // Marina Soler: sus rasgos son fijos (el informe depende de lo buena que sea en su trabajo).
  personas[RRHH_DEL_JUGADOR.id] = {
    id: RRHH_DEL_JUGADOR.id,
    nombre: RRHH_DEL_JUGADOR.nombre,
    puesto: RRHH_DEL_JUGADOR.puesto,
    empresaId: EMPRESA_DEL_JUGADOR,
    ubicacion: KOUROU,
    rasgos: RRHH_DEL_JUGADOR.rasgos,
    defectos: [],
    relaciones: { [EMPRESA_DEL_JUGADOR]: RELACION_INICIAL },
  };

  const empresas: Record<string, Empresa> = { [EMPRESA_DEL_JUGADOR]: empresaJugador };
  for (const s of SIMULADAS) {
    empresas[s.empresa.id] = nuevaEmpresa(s.empresa.id, s.empresa.nombre, s.empresa.rubro, null);
    personas[s.persona.id] = nuevaPersona(s.persona, s.empresa.id);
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
  };
  const inicial: Estado<DatosMundo> = crearNucleoVacio(p.semilla, p.ahoraMs);
  return asegurarAgenda({ ...inicial, azar, mundo });
}
