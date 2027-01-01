/**
 * Partida nueva: el mundo inicial con contenido hecho a mano (sin IA todavía).
 * Una empresa del jugador con una nave chica alquilada y una persona de
 * confianza, más dos empresas simuladas. Es una función pura: la semilla, la
 * hora y el dueño entran por parámetros, así la misma entrada da el mismo mundo.
 */
import { enteroEntre, nuevoAzar } from '@light-delay/comun';
import { ORGANIZACION_BANCO, PRESTAMO_INICIAL, parteDeOrganizacion, unidadInicialDe, type Transferencia } from '@light-delay/contrato';
import { PARAMETROS_ECONOMIA, elegirDiaDePagoSueldos } from './economia.js';
import { type Estado } from './agenda.js';
import type { Ubicacion } from './espacio.js';
import type { PerfilDeCliente } from '@light-delay/contrato';
import { PUERTO_ESPACIAL } from './lugares.js';
import { asegurarAgenda } from './mundo.js';
import { areaDelRol } from './altas.js';
import { type AltaPendiente, type DatosMundo, type Empresa, type Nucleo, type Persona, ID_DEL_PRIMER_MIEMBRO, PUESTOS_DEL_PRIMER_MIEMBRO, SUELDO_DEL_PRIMER_MIEMBRO, crearNucleoVacio, nuevaEmpresa } from './nucleo.js';
import { siguienteMatricula } from './matricula.js';
import { NOMBRE_PENDIENTE } from './contratacion.js';

export interface ParametrosPartida {
  readonly semilla: number;
  readonly ahoraMs: number;
  readonly duenoUid: string;
  readonly nombreEmpresa: string;
  /** Libre: la logística es solo un ejemplo. */
  readonly rubro: string;
  /** Primera sesión (propuesta 8.1): con el primer envío ya esperando y los candidatos en minutos. */
  readonly induccion?: boolean;
  /**
   * Gente de la empresa del jugador escrita a mano, solo para pruebas y herramientas. Una partida de verdad no la usa: la empresa empieza
   * solo con su ayudante (o asistente, secretaria…), que nace del motor de miembros, y el resto del equipo se consigue contratando.
   */
  readonly equipoInicial?: readonly Semilla[];
  /** La empresa nace sin nave: la primera decisión del equipo es conseguirla (comprarla o alquilarla). Las pruebas del motor solo siguen arrancando con una. */
  readonly sinNave?: boolean;
  /** Los clientes que propuso la IA (los valida y los termina de sortear el proveedor de organizaciones). */
  readonly clientesPropuestos?: unknown;
  /** Solo para pruebas y herramientas: clientes escritos a mano. Una partida de verdad los recibe del proveedor de organizaciones. */
  readonly clientes?: readonly ClienteAMano[];
}

export { BASE_SELENE } from './lugares.js';
const KOUROU = PUERTO_ESPACIAL;

export interface Semilla {
  readonly id: string;
  readonly nombre: string;
  readonly puesto: string;
  readonly ubicacion?: Ubicacion;
  readonly sueldoMensual?: number;
  /** Solo en gente escrita a mano para pruebas: esta persona lleva la empresa (`llevaLaEmpresaId`) en vez del primer miembro que nace del motor. */
  readonly llevaLaEmpresa?: boolean;
}

/** Un cliente escrito a mano (pruebas): su empresa, su perfil y, si se quiere, quién atiende. */
export interface ClienteAMano {
  readonly id: string;
  readonly nombre: string;
  readonly rubro: string;
  readonly perfil: PerfilDeCliente;
  readonly contacto?: Semilla;
}

export const EMPRESA_DEL_JUGADOR = 'e-jugador';

/** Las empresas simuladas no tienen caja propia: su plata está en la organización que las representa (docs/arquitectura-activos.md, 1.3). */
const sinCaja = (e: Empresa): Empresa => ({ ...e, finanzas: { ...e.finanzas, caja: 0 } });

/** La empresa del jugador arranca con un préstamo del banco: la plata sale de él (la economía es cerrada). */
const prestamoInicialDe = (empresaId: string, enMs: number): Transferencia => ({
  id: `prestamo-inicial:${empresaId}`,
  de: parteDeOrganizacion(ORGANIZACION_BANCO),
  a: parteDeOrganizacion(empresaId),
  monto: PRESTAMO_INICIAL,
  concepto: 'prestamo',
  enMs,
  nota: 'Préstamo inicial',
});

export function crearPartida(p: ParametrosPartida): Nucleo {
  const azar = crearNucleoVacio(p.semilla, p.ahoraMs).azar;
  const personas: Record<string, Persona> = {};

  const altas: AltaPendiente[] = [];
  const nuevaPersona = (s: Semilla, empresaId: string): Persona => {
    altas.push({ personaId: s.id, nombre: s.nombre, trataCon: empresaId, ...(empresaId === EMPRESA_DEL_JUGADOR ? areaDelRol(s.puesto, p.nombreEmpresa, p.rubro) : {}) });
    return { id: s.id, nombre: s.nombre, puesto: s.puesto, empresaId, ubicacion: s.ubicacion ?? KOUROU };
  };

  const base = nuevaEmpresa(EMPRESA_DEL_JUGADOR, p.nombreEmpresa, p.rubro, p.duenoUid);
  const empresaJugador: Empresa = {
    ...base,
    finanzas: {
      ...elegirDiaDePagoSueldos(base.finanzas, 1),
      sueldos: [
        { id: ID_DEL_PRIMER_MIEMBRO, mensual: SUELDO_DEL_PRIMER_MIEMBRO },
        ...(p.equipoInicial ?? []).map((s) => ({ id: s.id, mensual: s.sueldoMensual ?? PARAMETROS_ECONOMIA.sueldoComun })),
      ],
      alquileres: p.sinNave ? [] : [{ id: 'a-nave', mensual: PARAMETROS_ECONOMIA.alquilerNaveChica }],
    },
  };
  for (const s of p.equipoInicial ?? []) personas[s.id] = nuevaPersona(s, EMPRESA_DEL_JUGADOR);
  // El primer miembro nace del motor de miembros: el mundo solo dice para qué puesto, en qué empresa y de qué rubro; el proveedor le da nombre, historia y rasgos. El cargo se sortea (con un azar aparte, para no mover el del mundo).
  const puestoDelPrimero = PUESTOS_DEL_PRIMER_MIEMBRO[enteroEntre(nuevoAzar(p.semilla), 0, PUESTOS_DEL_PRIMER_MIEMBRO.length - 1).valor]!;
  personas[ID_DEL_PRIMER_MIEMBRO] = { id: ID_DEL_PRIMER_MIEMBRO, nombre: NOMBRE_PENDIENTE, puesto: puestoDelPrimero, empresaId: EMPRESA_DEL_JUGADOR, ubicacion: KOUROU };
  altas.push({
    personaId: ID_DEL_PRIMER_MIEMBRO,
    perfil: { puesto: puestoDelPrimero, empresa: p.nombreEmpresa, rubro: p.rubro, lugar: 'la base de lanzamiento de la empresa' },
    trataCon: EMPRESA_DEL_JUGADOR,
    ...areaDelRol(puestoDelPrimero, p.nombreEmpresa, p.rubro),
  });

  const empresas: Record<string, Empresa> = { [EMPRESA_DEL_JUGADOR]: empresaJugador };
  for (const c of p.clientes ?? []) {
    empresas[c.id] = sinCaja(nuevaEmpresa(c.id, c.nombre, c.rubro, null));
    if (!c.contacto) continue;
    const s = c.contacto;
    personas[s.id] = { id: s.id, nombre: NOMBRE_PENDIENTE, puesto: s.puesto, empresaId: c.id, ubicacion: s.ubicacion ?? KOUROU };
    altas.push({ personaId: s.id, perfil: { puesto: s.puesto, empresa: c.nombre, rubro: c.rubro, lugar: c.perfil.sitio === 'luna' ? 'la Luna' : 'la Tierra' }, trataCon: c.id });
  }

  const mat = siguienteMatricula(0, 'LN', 'CG');
  const mundo: DatosMundo = {
    empresas,
    personas,
    ...(p.clientes ? { perfilesDeClientes: Object.fromEntries(p.clientes.map((c) => [c.id, c.perfil])) } : {}),
    ...(p.clientesPropuestos ? { clientesPropuestos: p.clientesPropuestos } : {}),
    activos: p.sinNave ? {} : {
      'a-nave': {
        id: 'a-nave',
        empresaId: EMPRESA_DEL_JUGADOR,
        matricula: mat.matricula,
        modelo: 'Nave chica (alquilada)',
        unidadId: unidadInicialDe(EMPRESA_DEL_JUGADOR),
        estado: 'en-tierra',
        ubicacion: KOUROU,
        trayectoria: null,
      },
    },
    contadorMatriculas: mat.contador,
    altasPendientes: altas,
    transferenciasPendientes: [prestamoInicialDe(EMPRESA_DEL_JUGADOR, p.ahoraMs)],
    primerMiembroId: ID_DEL_PRIMER_MIEMBRO,
    ...((p.equipoInicial ?? []).find((s) => s.llevaLaEmpresa) ? { llevaLaEmpresaId: (p.equipoInicial ?? []).find((s) => s.llevaLaEmpresa)!.id } : {}),
    ...(p.induccion ? { fase: 'induccion' as const } : {}),
  };
  const inicial: Estado<DatosMundo> = crearNucleoVacio(p.semilla, p.ahoraMs);
  return asegurarAgenda({ ...inicial, azar, mundo });
}
