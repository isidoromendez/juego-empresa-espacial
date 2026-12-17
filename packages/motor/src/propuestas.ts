/**
 * Propuestas que puede hacer una persona (en la etapa 4, la IA al contestar) y que el motor
 * valida. Una propuesta nunca cambia el mundo por sí sola: el motor decide si cae dentro de la
 * autoridad de esa persona y de los límites. Lo que no pasa se descarta con su motivo.
 */
import { ajustarRelacion, type Relacion } from './personas.js';
import type { Nucleo } from './nucleo.js';
import { LARGOS_DE_PARTE } from './gerencia.js';
import { PARAMETROS_ECONOMIA } from './economia.js';
import { type DatoDeMemoria, MAX_LARGO_DEL_TEXTO, MemoriaInvalida, agregarDato, conMemoria, memoriaDe } from './memoria.js';

export type Propuesta =
  | { readonly tipo: 'ajustar-relacion'; readonly confianza?: number | undefined; readonly lealtad?: number | undefined; readonly roces?: number | undefined }
  /** Pedir plata de la caja de la empresa de la persona. */
  | { readonly tipo: 'gastar'; readonly monto: number; readonly concepto: string }
  /** Lo que el dueño le pidió y el motor sabe aplicar: `autonomia` ('decide-solo' | 'consulta-siempre') y/o `pagoMaximoSinConsultar`. */
  | { readonly tipo: 'guardar-criterio'; readonly texto: string; readonly autonomia?: string | undefined; readonly pagoMaximoSinConsultar?: number | undefined }
  /** Lo que el dueño dijo y el motor no puede aplicar solo: queda como recuerdo para pesarlo después. */
  | { readonly tipo: 'guardar-recuerdo'; readonly texto: string }
  /** Cómo quiere el dueño que trabaje: hoy, cada cuántas horas manda su parte (0 = no manda). */
  | { readonly tipo: 'cambiar-costumbre'; readonly texto: string; readonly parteCadaHoras?: number | undefined; readonly largoDelParte?: string | undefined };

/** Puestos que pueden mover plata (propuesta) y hasta cuánto por pedido. */
export const AUTORIDAD_DE_GASTO: Readonly<Record<string, number>> = {
  'Gerente de operaciones': 10_000,
  'Jefa de planta': 10_000,
};

export interface Rechazo {
  readonly propuesta: Propuesta;
  readonly motivo: string;
}

export interface ResultadoPropuestas {
  readonly nucleo: Nucleo;
  readonly aplicadas: readonly Propuesta[];
  readonly rechazadas: readonly Rechazo[];
}

/** Máximo de pago que se puede fijar como umbral (propuesta): lo que ningún pedido supera por mucho. */
export const PAGO_MAXIMO_FIJABLE = 1_000_000;

/**
 * Convierte una propuesta de memoria en el dato que se guarda, o dice por qué no. Solo la memoria de miembros del
 * equipo del jugador cambia con lo que él dice; lo guardado queda como "lo que dijo el dueño en un chat", que es
 * lo que más pesa en un choque (lo último manda).
 */
function datoDePropuesta(p: Extract<Propuesta, { tipo: 'guardar-criterio' | 'guardar-recuerdo' | 'cambiar-costumbre' }>, ahoraMs: number): DatoDeMemoria | string {
  const texto = p.texto.trim();
  if (!texto) return 'Falta el texto de lo que dijo el dueño.';
  const base = { texto: texto.slice(0, MAX_LARGO_DEL_TEXTO), origen: 'dueno-en-chat' as const, desdeMs: ahoraMs };
  if (p.tipo === 'guardar-recuerdo') return { ...base, id: `recuerdo-${ahoraMs}`, clase: 'recuerdo' };
  if (p.tipo === 'cambiar-costumbre') {
    const estructura: Record<string, string | number> = {};
    if (p.parteCadaHoras !== undefined) {
      const h = p.parteCadaHoras;
      if (!Number.isFinite(h) || h < 0 || h > 168) return 'La frecuencia del parte tiene que ir de 0 a 168 horas.';
      estructura['parteCadaHoras'] = h === 0 ? 0 : Math.max(1, Math.round(h));
    }
    if (p.largoDelParte !== undefined) {
      if (!(LARGOS_DE_PARTE as readonly string[]).includes(p.largoDelParte)) return 'El largo del parte tiene que ser breve, normal o completo.';
      estructura['largoDelParte'] = p.largoDelParte;
    }
    const claves = Object.keys(estructura).sort();
    if (claves.length === 0) return 'Una costumbre necesita decir cada cuánto o qué largo tiene el parte.';
    return { ...base, id: `costumbre-${claves.join('+')}`, clase: 'costumbre', estructura };
  }
  const estructura: Record<string, string | number> = {};
  if (p.autonomia !== undefined) {
    if (p.autonomia !== 'decide-solo' && p.autonomia !== 'consulta-siempre') return 'La autonomía tiene que ser decide-solo o consulta-siempre.';
    estructura['autonomia'] = p.autonomia;
  }
  if (p.pagoMaximoSinConsultar !== undefined) {
    const m = p.pagoMaximoSinConsultar;
    if (!Number.isFinite(m) || m <= 0 || m > PAGO_MAXIMO_FIJABLE) return `El monto tiene que ir de 1 a ${PAGO_MAXIMO_FIJABLE}.`;
    estructura['pagoMaximoSinConsultar'] = Math.round(m);
  }
  const claves = Object.keys(estructura).sort();
  if (claves.length === 0) return 'Un criterio necesita algo que el sistema sepa aplicar; si no, es un recuerdo.';
  return { ...base, id: `criterio-${claves.join('+')}`, clase: 'criterio', estructura };
}

export function aplicarPropuestas(nucleo: Nucleo, personaId: string, propuestas: readonly Propuesta[], ahoraMs: number = nucleo.avanzadoHasta): ResultadoPropuestas {
  let n = nucleo;
  const aplicadas: Propuesta[] = [];
  const rechazadas: Rechazo[] = [];

  for (const p of propuestas) {
    const persona = n.mundo.personas[personaId];
    if (!persona) {
      rechazadas.push({ propuesta: p, motivo: 'La persona no existe.' });
      continue;
    }
    if (p.tipo === 'ajustar-relacion') {
      const empresaId = persona.empresaId;
      if (!empresaId || !persona.relaciones[empresaId]) {
        rechazadas.push({ propuesta: p, motivo: 'No hay relación que ajustar.' });
        continue;
      }
      const ajuste: Partial<Relacion> = {
        ...(p.confianza !== undefined ? { confianza: p.confianza } : {}),
        ...(p.lealtad !== undefined ? { lealtad: p.lealtad } : {}),
        ...(p.roces !== undefined ? { roces: p.roces } : {}),
      };
      const nueva = ajustarRelacion(persona.relaciones[empresaId]!, ajuste);
      n = { ...n, mundo: { ...n.mundo, personas: { ...n.mundo.personas, [personaId]: { ...persona, relaciones: { ...persona.relaciones, [empresaId]: nueva } } } } };
      aplicadas.push(p);
      continue;
    }
    if (p.tipo === 'guardar-criterio' || p.tipo === 'guardar-recuerdo' || p.tipo === 'cambiar-costumbre') {
      const empresa = persona.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
      if (!empresa || empresa.duenoUid === null) {
        rechazadas.push({ propuesta: p, motivo: 'Solo se recuerda lo que el dueño le dice a su propio equipo.' });
        continue;
      }
      const dato = datoDePropuesta(p, ahoraMs);
      if (typeof dato === 'string') {
        rechazadas.push({ propuesta: p, motivo: dato });
        continue;
      }
      try {
        n = { ...n, mundo: conMemoria(n.mundo, agregarDato(memoriaDe(n.mundo, personaId), dato, ahoraMs)) };
        aplicadas.push(p);
      } catch (e) {
        if (!(e instanceof MemoriaInvalida)) throw e;
        rechazadas.push({ propuesta: p, motivo: e.message });
      }
      continue;
    }
    // gastar
    const limite = AUTORIDAD_DE_GASTO[persona.puesto];
    const empresa = persona.empresaId ? n.mundo.empresas[persona.empresaId] : undefined;
    if (limite === undefined) {
      rechazadas.push({ propuesta: p, motivo: `${persona.puesto} no tiene autoridad para mover plata.` });
    } else if (!Number.isInteger(p.monto) || p.monto <= 0) {
      rechazadas.push({ propuesta: p, motivo: 'El monto debe ser un entero positivo.' });
    } else if (p.monto > limite) {
      rechazadas.push({ propuesta: p, motivo: `Supera lo que ${persona.puesto} puede decidir solo (${limite}).` });
    } else if (!empresa || empresa.duenoUid === null) {
      rechazadas.push({ propuesta: p, motivo: 'Solo se gasta de la caja de la empresa del jugador.' });
    } else if (empresa.finanzas.caja - p.monto < -PARAMETROS_ECONOMIA.capitalSemilla) {
      rechazadas.push({ propuesta: p, motivo: 'La caja no lo soporta.' });
    } else {
      n = { ...n, mundo: { ...n.mundo, empresas: { ...n.mundo.empresas, [empresa.id]: { ...empresa, finanzas: { ...empresa.finanzas, caja: empresa.finanzas.caja - p.monto } } } } };
      aplicadas.push(p);
    }
  }
  return { nucleo: n, aplicadas, rechazadas };
}
