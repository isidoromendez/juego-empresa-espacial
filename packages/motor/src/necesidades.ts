/**
 * Necesidades con causa de los clientes simulados (docs/arquitectura-activos.md, 1.2): un cliente no pide por sorteo. Tiene su
 * propio consumo (lo que gasta y le falta) y su propia producción (lo que acumula y le sobra), y el estado de cada cosa cambia
 * con el tiempo. Cuando le falta o le sobra algo, su miembro de contacto pide transporte; la urgencia sale de cuánto le queda
 * de verdad. Todo es una cuenta pura sobre el tiempo: el azar queda solo para los imprevistos del entorno.
 *
 * Los números son valores de partida (propuesta) para calibrar con el tablero económico.
 */
import type { PerfilDeCliente } from '@light-delay/contrato';
import type { DatosMundo, EstadoDeCliente, Pedido } from './nucleo.js';
import type { Sitio } from './lugares.js';

const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;

/** Cuántos días de consumo le quedan para que pida reposición. */
export const DIAS_DE_AVISO = 12;
/** Desde qué fracción del depósito de lo que produce pide que se lo lleven. */
export const LLENADO_PARA_PEDIR = 0.7;
/** Cuántos días de consumo quiere cubrir con cada pedido de reposición. */
const DIAS_QUE_QUIERE_CUBRIR = 15;
const otroSitio = (s: Sitio): Sitio => (s === 'luna' ? 'tierra' : 'luna');
const entre = (x: number, a: number, b: number): number => Math.min(b, Math.max(a, x));
const redondear = (kg: number): number => Math.round(kg / 50) * 50;
const conMayuscula = (t: string): string => t.charAt(0).toUpperCase() + t.slice(1);

/** El estado del cliente a esta hora (si nunca se miró, arranca ahora con lo que tenía al nacer). */
export function estadoDeClienteA(mundo: DatosMundo, clienteId: string, ahoraMs: number): EstadoDeCliente | undefined {
  const perfil = mundo.perfilesDeClientes?.[clienteId];
  if (!perfil) return undefined;
  const guardado = mundo.clientes?.[clienteId];
  const dias = guardado ? Math.max(0, ahoraMs - guardado.actualizadoMs) / DIA_MS : 0;
  const kg: Record<string, number> = {};
  for (const b of perfil.consume) kg[b.nombre] = entre((guardado?.kg[b.nombre] ?? b.inicialKg) - b.porDia * dias, 0, b.capacidadKg);
  for (const b of perfil.produce) kg[b.nombre] = entre((guardado?.kg[b.nombre] ?? b.inicialKg) + b.porDia * dias, 0, b.capacidadKg);
  return { actualizadoMs: ahoraMs, kg };
}

export const conEstadoDeCliente = (mundo: DatosMundo, clienteId: string, estado: EstadoDeCliente): DatosMundo => ({ ...mundo, clientes: { ...(mundo.clientes ?? {}), [clienteId]: estado } });

/** Lo que el cliente necesita hoy, dicho como un pedido por armar (sin id ni empresa). */
export interface NecesidadDeTransporte {
  readonly bien: string;
  readonly origen: Sitio;
  readonly destino: Sitio;
  readonly carga: string;
  readonly kg: number;
  readonly urgencia: number; // 0 a 1
  readonly venceEnMs: number;
  readonly causa: string;
}

/** Qué le falta o le sobra al cliente hoy, de lo más urgente a lo menos, sin pedir dos veces lo que ya está en marcha. */
export function necesidadesDeCliente(estado: EstadoDeCliente, nombre: string, enMarcha: readonly Pick<Pedido, 'bien'>[], perfil: PerfilDeCliente): readonly NecesidadDeTransporte[] {
  const salida: NecesidadDeTransporte[] = [];
  const yaPidio = (bien: string): boolean => enMarcha.some((p) => p.bien === bien);
  const aca = perfil.sitio;
  const alla = otroSitio(aca);
  const kgDe = (x: number): number => entre(redondear(x), perfil.pedidoMinKg, perfil.pedidoMaxKg);
  for (const b of perfil.consume) {
    const tiene = estado.kg[b.nombre] ?? 0;
    const dias = b.porDia > 0 ? tiene / b.porDia : Infinity;
    if (dias >= DIAS_DE_AVISO || yaPidio(b.nombre)) continue;
    salida.push({
      bien: b.nombre,
      origen: alla,
      destino: aca,
      carga: `${conMayuscula(b.nombre)} para ${nombre}`,
      kg: kgDe(DIAS_QUE_QUIERE_CUBRIR * b.porDia - tiene),
      urgencia: entre((DIAS_DE_AVISO - dias) / DIAS_DE_AVISO, 0, 1),
      venceEnMs: entre(dias * DIA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `A ${nombre} le quedan unos ${Math.max(0, Math.floor(dias))} días de ${b.nombre}`,
    });
  }
  for (const b of perfil.produce) {
    const tiene = estado.kg[b.nombre] ?? 0;
    const llenado = tiene / b.capacidadKg;
    if (llenado < LLENADO_PARA_PEDIR || yaPidio(b.nombre)) continue;
    const horasParaLlenar = b.porDia > 0 ? ((b.capacidadKg - tiene) / b.porDia) * 24 : 48;
    salida.push({
      bien: b.nombre,
      origen: aca,
      destino: alla,
      carga: conMayuscula(b.nombre),
      kg: kgDe(tiene),
      urgencia: entre((llenado - LLENADO_PARA_PEDIR) / (1 - LLENADO_PARA_PEDIR), 0, 1),
      venceEnMs: entre(horasParaLlenar * HORA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `El depósito de ${b.nombre} de ${nombre} está al ${Math.round(llenado * 100)} %`,
    });
  }
  return salida.sort((a, b) => b.urgencia - a.urgencia);
}

/** Cuánto paga el cliente: 30.000 más 30 por kilo, más hasta un 60 % si la urgencia es máxima. Redondeado a 100. */
export const pagoPorNecesidad = (kg: number, urgencia: number): number => Math.round((30_000 + kg * 30) * (1 + 0.6 * urgencia) / 100) * 100;

/** Una entrega cambia la existencia del cliente: lo que consume sube al llegarle, lo que produce baja al salir. */
export function conLaEntrega(mundo: DatosMundo, p: Pick<Pedido, 'clienteId' | 'bien' | 'kg' | 'destino'>, ahoraMs: number): DatosMundo {
  const estado = estadoDeClienteA(mundo, p.clienteId, ahoraMs);
  const perfil = mundo.perfilesDeClientes?.[p.clienteId];
  if (!estado || !perfil || !p.bien) return mundo;
  const consumido = perfil.consume.find((b) => b.nombre === p.bien && p.destino === perfil.sitio);
  const bien = consumido ?? perfil.produce.find((b) => b.nombre === p.bien);
  if (!bien) return mundo;
  const kg = entre((estado.kg[bien.nombre] ?? 0) + (consumido ? p.kg : -p.kg), 0, bien.capacidadKg);
  return conEstadoDeCliente(mundo, p.clienteId, { ...estado, kg: { ...estado.kg, [bien.nombre]: kg } });
}
