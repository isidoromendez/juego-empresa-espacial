/**
 * El mundo económico inicial (docs/arquitectura-activos.md, 1.3 y 1.2): unas doce organizaciones fijas y de cuatro a seis
 * clientes según el rubro. Es el único momento en que se crea plata: el total del mundo se reparte entre las organizaciones
 * y desde ahí solo se mueve. Determinístico por semilla.
 */
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import { ORGANIZACION_ARRENDADOR, ORGANIZACION_BANCO, ORGANIZACION_GOBIERNO, ORGANIZACION_TALLER, TASA_DE_IMPUESTO_INICIAL, TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import type { FuncionDeOrganizacion, Organizacion } from './tipos.js';

interface Plano {
  readonly id: string;
  readonly nombre: string;
  readonly tipo: 'privada' | 'gobierno';
  readonly funcion: FuncionDeOrganizacion;
  readonly rubro: string;
  readonly cultura: string;
  readonly cuerpo?: 'tierra' | 'luna';
  /** Parte del total del mundo (las partes de todos los planos más las de los clientes suman 1). */
  readonly parte: number;
}

const FIJAS: readonly Plano[] = [
  { id: ORGANIZACION_GOBIERNO, nombre: 'Administración Solar', tipo: 'gobierno', funcion: 'gobierno', rubro: 'gobierno', parte: 0.04, cultura: 'Burocrática y lenta, pero justa. Cobra el impuesto a toda operación y gasta lo que recauda en obras y contratos.' },
  { id: ORGANIZACION_BANCO, nombre: 'Banco Orbital', tipo: 'privada', funcion: 'banco', rubro: 'finanzas', parte: 0.4, cultura: 'Prudente y metódica. Presta con interés bajo a quien muestra con qué pagar y no negocia el techo de lo que presta.' },
  { id: ORGANIZACION_ARRENDADOR, nombre: 'Alquileres Cislunares', tipo: 'privada', funcion: 'arrendador', rubro: 'alquiler de naves', parte: 0.03, cultura: 'Práctica y flexible. Alquila naves usadas por mes y prefiere un cliente estable a un precio alto.' },
  { id: ORGANIZACION_TALLER, nombre: 'Taller Espacial Meridiano', tipo: 'privada', funcion: 'taller', rubro: 'reparaciones', parte: 0.02, cultura: 'Artesanal y orgullosa de su trabajo. Repara bien y cobra lo justo; no promete plazos que no puede cumplir.' },
  { id: 'o-astillero-a', nombre: 'Astilleros Kepler', tipo: 'privada', funcion: 'astillero', rubro: 'construcción de naves', parte: 0.06, cultura: 'Ingenieril y conservadora. Fabrica series de naves probadas y desconfía de los pedidos a medida.' },
  { id: 'o-astillero-b', nombre: 'Astilleros Hadley', tipo: 'privada', funcion: 'astillero', rubro: 'construcción de naves', parte: 0.05, cultura: 'Ambiciosa y comercial. Compite con precio y plazos y negocia casi todo.' },
  { id: 'o-combustible-t', cuerpo: 'tierra', nombre: 'Combustibles de la Tierra', tipo: 'privada', funcion: 'productor-de-combustible', rubro: 'combustible', parte: 0.04, cultura: 'Industrial y estable. Produce a ritmo fijo y vende por stock disponible.' },
  { id: 'o-combustible-l', cuerpo: 'luna', nombre: 'Hielo Lunar S.A.', tipo: 'privada', funcion: 'productor-de-combustible', rubro: 'combustible', parte: 0.04, cultura: 'Austera y aislada. Extrae agua de los polos y la convierte en propelente; todo es escaso y se paga.' },
  { id: 'o-estacion-1', cuerpo: 'tierra', nombre: 'Estación de Carga LEO-1', tipo: 'privada', funcion: 'estacion-de-carga', rubro: 'estaciones', parte: 0.03, cultura: 'Eficiente y puntual. Recibe naves en órbita, carga y descarga, y cobra por servicio.' },
  { id: 'o-estacion-2', cuerpo: 'luna', nombre: 'Estación de Carga Selene', tipo: 'privada', funcion: 'estacion-de-carga', rubro: 'estaciones', parte: 0.03, cultura: 'Relajada y hospitalaria. Atiende a quien llega de lejos y negocia plazos.' },
  { id: 'o-lanzadora-t', cuerpo: 'tierra', nombre: 'Lanzadora Ecuatorial', tipo: 'privada', funcion: 'lanzadora', rubro: 'lanzamientos', parte: 0.04, cultura: 'Seria y regulada. Sube carga desde la superficie de la Tierra y no acepta improvisaciones.' },
  { id: 'o-lanzadora-l', cuerpo: 'luna', nombre: 'Lanzadora Mare Imbrium', tipo: 'privada', funcion: 'lanzadora', rubro: 'lanzamientos', parte: 0.03, cultura: 'Pequeña y ingeniosa. Sube carga desde la superficie lunar con poco margen.' },
  { id: 'o-consumo', nombre: 'Colonias Unidas', tipo: 'privada', funcion: 'consumo-final', rubro: 'consumo final', parte: 0.03, cultura: 'Grande y lenta. Consume lo que llega a las colonias y paga sin discutir.' },
];

const CLIENTES: readonly { readonly nombre: string; readonly cultura: string }[] = [
  { nombre: 'Minera Orión', cultura: 'Dura y directa. Compra rápido, regatea el precio y espera cumplimiento.' },
  { nombre: 'Laboratorios Ceres', cultura: 'Metódica y exigente con los plazos; paga bien lo que necesita.' },
  { nombre: 'Agrícola Marte Verde', cultura: 'Paciente y cercana. Prefiere proveedores de confianza y paga al recibir.' },
  { nombre: 'Distribuidora Tycho', cultura: 'Apurada y desordenada. Cambia de idea, pero paga puntual.' },
  { nombre: 'Observatorio Selene', cultura: 'Académica y cuidadosa con lo frágil. Valora el trato antes que el precio.' },
  { nombre: 'Fábrica Gagarin', cultura: 'Industrial y fría. Compra por volumen y exige entregas escalonadas.' },
];

/** Parte del total que se reparte entre los clientes (en partes iguales). */
const PARTE_DE_CLIENTES = 0.17;

export interface MundoEconomicoInicial {
  readonly organizaciones: readonly Organizacion[];
  readonly azar: EstadoAzar;
}

export function generarMundoEconomico(azarInicial: EstadoAzar, total = TOTAL_DE_CREDITOS_DEL_MUNDO): MundoEconomicoInicial {
  const n = enteroEntre(azarInicial, 4, 6);
  const cantidad = n.valor;
  const porCliente = Math.floor(total * (PARTE_DE_CLIENTES / cantidad));
  const fijas = FIJAS.map((p) => ({ ...(p.cuerpo ? { cuerpo: p.cuerpo } : {}), id: p.id, nombre: p.nombre, tipo: p.tipo, funcion: p.funcion, rubro: p.rubro, cultura: p.cultura, caja: Math.floor(total * p.parte) }));
  const clientes = CLIENTES.slice(0, cantidad).map((c, i) => ({
    id: `o-cliente-${i + 1}`,
    nombre: c.nombre,
    tipo: 'privada' as const,
    funcion: 'cliente' as const,
    rubro: 'cliente',
    cultura: c.cultura,
    caja: porCliente,
  }));
  const orgs: Organizacion[] = [...fijas, ...clientes].map((o) => ({
    ...o,
    ...(o.funcion === 'gobierno' ? { politica: { tasaDeImpuesto: TASA_DE_IMPUESTO_INICIAL } } : {}),
  }));
  // El resto (redondeos) va al banco, así el total del mundo es exacto.
  const sumado = orgs.reduce((s, o) => s + o.caja, 0);
  const ajustadas = orgs.map((o) => (o.id === ORGANIZACION_BANCO ? { ...o, caja: o.caja + (total - sumado) } : o));
  return { organizaciones: ajustadas, azar: n.azar };
}

/** La empresa de un jugador nace sin plata propia: su capital es el préstamo del banco. */
export function organizacionDeJugador(args: { readonly id: string; readonly nombre: string; readonly rubro: string; readonly duenoUid: string; readonly cultura: string }): Organizacion {
  return { id: args.id, nombre: args.nombre, tipo: 'privada', funcion: 'empresa-del-jugador', rubro: args.rubro, duenoUid: args.duenoUid, cultura: args.cultura, caja: 0 };
}
