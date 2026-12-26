/**
 * Necesidades con causa de los clientes simulados (docs/arquitectura-activos.md, 1.2): un cliente no pide por sorteo. Tiene su
 * propio consumo (lo que gasta y le falta) y su propia producción (lo que acumula y le sobra), y el estado de cada cosa cambia
 * con el tiempo. Cuando le falta o le sobra algo, su miembro de contacto pide transporte; la urgencia sale de cuánto le queda
 * de verdad. Todo es una cuenta pura sobre el tiempo: el azar queda solo para los imprevistos del entorno.
 *
 * Los números son valores de partida (propuesta) para calibrar con el tablero económico.
 */
import type { DatosMundo, EstadoDeCliente, ExistenciaDeCliente, Pedido } from './nucleo.js';
import type { Sitio } from './lugares.js';

const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;

/** Cuántos días de consumo le quedan para que pida reposición. */
export const DIAS_DE_AVISO = 12;
/** Desde qué fracción del depósito de lo que produce pide que se lo lleven. */
export const LLENADO_PARA_PEDIR = 0.7;
/** Cuántos días de consumo quiere cubrir con cada pedido de reposición. */
const DIAS_QUE_QUIERE_CUBRIR = 15;
export const KG_MIN_POR_PEDIDO = 200;
export const KG_MAX_POR_PEDIDO = 800;

/** Cómo arranca Selene Minerales (la base lunar): gasta víveres y repuestos y acumula ilmenita. */
export const ESTADO_INICIAL_DE_SELENE = (ahoraMs: number): EstadoDeCliente => ({
  actualizadoMs: ahoraMs,
  consumo: { kg: 1150, kgPorDia: -100, capacidadKg: 4000 },
  produccion: { kg: 1500, kgPorDia: 150, capacidadKg: 3000 },
});

const entre = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const redondear = (kg: number): number => Math.round(kg / 50) * 50;

const avanzar = (e: ExistenciaDeCliente, ms: number): ExistenciaDeCliente => ({ ...e, kg: entre(e.kg + (e.kgPorDia * ms) / DIA_MS, 0, e.capacidadKg) });

/** El estado del cliente a esta hora (si nunca se miró, arranca ahora). */
export function estadoDeClienteA(mundo: DatosMundo, clienteId: string, ahoraMs: number): EstadoDeCliente | undefined {
  const guardado = mundo.clientes?.[clienteId];
  if (guardado) {
    const ms = Math.max(0, ahoraMs - guardado.actualizadoMs);
    return { actualizadoMs: ahoraMs, consumo: avanzar(guardado.consumo, ms), produccion: avanzar(guardado.produccion, ms) };
  }
  return clienteId === 'e-selene' ? ESTADO_INICIAL_DE_SELENE(ahoraMs) : undefined;
}

export const conEstadoDeCliente = (mundo: DatosMundo, clienteId: string, estado: EstadoDeCliente): DatosMundo => ({ ...mundo, clientes: { ...(mundo.clientes ?? {}), [clienteId]: estado } });

/** Lo que el cliente necesita hoy, dicho como un pedido por armar (sin id ni empresa). */
export interface NecesidadDeTransporte {
  readonly origen: Sitio;
  readonly destino: Sitio;
  readonly carga: string;
  readonly kg: number;
  readonly urgencia: number; // 0 a 1
  readonly venceEnMs: number;
  readonly causa: string;
}

/** Qué le falta o le sobra al cliente hoy, mirando también los pedidos que ya están en marcha para no pedir dos veces lo mismo. */
export function necesidadesDeCliente(estado: EstadoDeCliente, nombre: string, enMarcha: readonly Pick<Pedido, 'origen' | 'destino'>[]): readonly NecesidadDeTransporte[] {
  const salida: NecesidadDeTransporte[] = [];
  const yaPidio = (origen: Sitio, destino: Sitio): boolean => enMarcha.some((p) => (p.origen ?? 'tierra') === origen && p.destino === destino);
  const gasto = -estado.consumo.kgPorDia;
  const dias = gasto > 0 ? estado.consumo.kg / gasto : Infinity;
  if (dias < DIAS_DE_AVISO && !yaPidio('tierra', 'luna')) {
    const falta = DIAS_QUE_QUIERE_CUBRIR * gasto - estado.consumo.kg;
    const urgencia = entre((DIAS_DE_AVISO - dias) / DIAS_DE_AVISO, 0, 1);
    salida.push({
      origen: 'tierra',
      destino: 'luna',
      carga: 'Víveres y repuestos para la base',
      kg: entre(redondear(falta), KG_MIN_POR_PEDIDO, KG_MAX_POR_PEDIDO),
      urgencia,
      venceEnMs: entre(dias * DIA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `A ${nombre} le quedan unos ${Math.max(0, Math.floor(dias))} días de víveres y repuestos`,
    });
  }
  const llenado = estado.produccion.kg / estado.produccion.capacidadKg;
  if (llenado >= LLENADO_PARA_PEDIR && !yaPidio('luna', 'tierra')) {
    const horasParaLlenar = estado.produccion.kgPorDia > 0 ? ((estado.produccion.capacidadKg - estado.produccion.kg) / estado.produccion.kgPorDia) * 24 : 48;
    salida.push({
      origen: 'luna',
      destino: 'tierra',
      carga: 'Ilmenita refinada',
      kg: entre(redondear(estado.produccion.kg), KG_MIN_POR_PEDIDO, KG_MAX_POR_PEDIDO),
      urgencia: entre((llenado - LLENADO_PARA_PEDIR) / (1 - LLENADO_PARA_PEDIR), 0, 1),
      venceEnMs: entre(horasParaLlenar * HORA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `El depósito de ilmenita de ${nombre} está al ${Math.round(llenado * 100)} %`,
    });
  }
  return salida;
}

/** Cuánto paga el cliente: 30.000 más 30 por kilo, más hasta un 60 % si la urgencia es máxima. Redondeado a 100. */
export const pagoPorNecesidad = (kg: number, urgencia: number): number => Math.round((30_000 + kg * 30) * (1 + 0.6 * urgencia) / 100) * 100;

/** Una entrega cambia la existencia del cliente: lo que llega a la Luna le suma lo que gasta; lo que sale de la Luna le saca lo que acumula. */
export function conLaEntrega(mundo: DatosMundo, p: Pick<Pedido, 'clienteId' | 'kg' | 'origen' | 'destino'>, ahoraMs: number): DatosMundo {
  const estado = estadoDeClienteA(mundo, p.clienteId, ahoraMs);
  if (!estado) return mundo;
  const consumo = p.destino === 'luna' ? { ...estado.consumo, kg: entre(estado.consumo.kg + p.kg, 0, estado.consumo.capacidadKg) } : estado.consumo;
  const produccion = (p.origen ?? 'tierra') === 'luna' ? { ...estado.produccion, kg: entre(estado.produccion.kg - p.kg, 0, estado.produccion.capacidadKg) } : estado.produccion;
  return conEstadoDeCliente(mundo, p.clienteId, { actualizadoMs: ahoraMs, consumo, produccion });
}
