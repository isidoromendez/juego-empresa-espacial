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

/**
 * Cómo es cada cliente simulado: dónde está, qué consume, qué acumula y con qué existencias arranca. Todos los clientes usan la
 * misma cuenta (lo que gastan les llega desde el otro sitio; lo que acumulan lo mandan al otro sitio): cambian los datos, no el mecanismo.
 */
export interface PerfilDeCliente {
  readonly sitio: Sitio;
  readonly consume: string;
  readonly produce: string;
  readonly cargaQueConsume: string;
  readonly cargaQueProduce: string;
  readonly inicial: (ahoraMs: number) => EstadoDeCliente;
}

const otroSitio = (s: Sitio): Sitio => (s === 'luna' ? 'tierra' : 'luna');

/** Selene Minerales (la base lunar): gasta víveres y repuestos y acumula ilmenita. */
export const PERFIL_DE_SELENE: PerfilDeCliente = {
  sitio: 'luna',
  consume: 'víveres y repuestos',
  produce: 'ilmenita',
  cargaQueConsume: 'Víveres y repuestos para la base',
  cargaQueProduce: 'Ilmenita refinada',
  inicial: (ahoraMs) => ({ actualizadoMs: ahoraMs, consumo: { kg: 1150, kgPorDia: -100, capacidadKg: 4000 }, produccion: { kg: 1500, kgPorDia: 150, capacidadKg: 3000 } }),
};

/** Orbital Sur (transporte orbital, en la Tierra): gasta propelente lunar y acumula carga que no alcanza a llevar. */
export const PERFIL_DE_ORBITAL: PerfilDeCliente = {
  sitio: 'tierra',
  consume: 'propelente de hielo lunar',
  produce: 'carga excedente',
  cargaQueConsume: 'Hielo lunar procesado para propelente',
  cargaQueProduce: 'Carga excedente para la Luna',
  inicial: (ahoraMs) => ({ actualizadoMs: ahoraMs, consumo: { kg: 1000, kgPorDia: -80, capacidadKg: 3000 }, produccion: { kg: 800, kgPorDia: 110, capacidadKg: 2500 } }),
};

/** Los clientes que existen, en el orden en que se miran. */
export const PERFILES_DE_CLIENTES: Readonly<Record<string, PerfilDeCliente>> = { 'e-selene': PERFIL_DE_SELENE, 'e-orbital': PERFIL_DE_ORBITAL };
export const ESTADO_INICIAL_DE_SELENE = PERFIL_DE_SELENE.inicial;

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
  return PERFILES_DE_CLIENTES[clienteId]?.inicial(ahoraMs);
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
export function necesidadesDeCliente(estado: EstadoDeCliente, nombre: string, enMarcha: readonly Pick<Pedido, 'origen' | 'destino'>[], perfil: PerfilDeCliente = PERFIL_DE_SELENE): readonly NecesidadDeTransporte[] {
  const salida: NecesidadDeTransporte[] = [];
  const yaPidio = (origen: Sitio, destino: Sitio): boolean => enMarcha.some((p) => (p.origen ?? 'tierra') === origen && p.destino === destino);
  const gasto = -estado.consumo.kgPorDia;
  const dias = gasto > 0 ? estado.consumo.kg / gasto : Infinity;
  const aca = perfil.sitio;
  const alla = otroSitio(aca);
  if (dias < DIAS_DE_AVISO && !yaPidio(alla, aca)) {
    const falta = DIAS_QUE_QUIERE_CUBRIR * gasto - estado.consumo.kg;
    const urgencia = entre((DIAS_DE_AVISO - dias) / DIAS_DE_AVISO, 0, 1);
    salida.push({
      origen: alla,
      destino: aca,
      carga: perfil.cargaQueConsume,
      kg: entre(redondear(falta), KG_MIN_POR_PEDIDO, KG_MAX_POR_PEDIDO),
      urgencia,
      venceEnMs: entre(dias * DIA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `A ${nombre} le quedan unos ${Math.max(0, Math.floor(dias))} días de ${perfil.consume}`,
    });
  }
  const llenado = estado.produccion.kg / estado.produccion.capacidadKg;
  if (llenado >= LLENADO_PARA_PEDIR && !yaPidio(aca, alla)) {
    const horasParaLlenar = estado.produccion.kgPorDia > 0 ? ((estado.produccion.capacidadKg - estado.produccion.kg) / estado.produccion.kgPorDia) * 24 : 48;
    salida.push({
      origen: aca,
      destino: alla,
      carga: perfil.cargaQueProduce,
      kg: entre(redondear(estado.produccion.kg), KG_MIN_POR_PEDIDO, KG_MAX_POR_PEDIDO),
      urgencia: entre((llenado - LLENADO_PARA_PEDIR) / (1 - LLENADO_PARA_PEDIR), 0, 1),
      venceEnMs: entre(horasParaLlenar * HORA_MS, 12 * HORA_MS, 48 * HORA_MS),
      causa: `El depósito de ${perfil.produce} de ${nombre} está al ${Math.round(llenado * 100)} %`,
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
  const sitio = (PERFILES_DE_CLIENTES[p.clienteId] ?? PERFIL_DE_SELENE).sitio;
  const consumo = p.destino === sitio ? { ...estado.consumo, kg: entre(estado.consumo.kg + p.kg, 0, estado.consumo.capacidadKg) } : estado.consumo;
  const produccion = (p.origen ?? 'tierra') === sitio ? { ...estado.produccion, kg: entre(estado.produccion.kg - p.kg, 0, estado.produccion.capacidadKg) } : estado.produccion;
  return conEstadoDeCliente(mundo, p.clienteId, { actualizadoMs: ahoraMs, consumo, produccion });
}
