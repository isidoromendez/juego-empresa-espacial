/**
 * Los clientes de cada mundo nacen sorteados (docs/ideas.md, 19): quién es, dónde está, qué consume y qué produce, a qué ritmo y
 * con qué existencias arranca. La IA puede proponer quiénes son; los números salen siempre de la semilla, dentro de topes. Después
 * sus pedidos salen de sus necesidades, no de un sorteo.
 */
import { type EstadoAzar, enteroEntre } from '@light-delay/comun';
import type { BienDeCliente, ClientePropuesto, ComercioDeCliente } from '@light-delay/contrato';

/** Rubros de los que sale un cliente cuando no hay propuesta de la IA: un dato, no una lista de clientes. */
const ARQUETIPOS: readonly (Omit<ClientePropuesto, 'nombre' | 'cultura'> & { readonly nombres: readonly string[] })[] = [
  { rubro: 'minería lunar', sitio: 'luna', nombres: ['Minera Orión', 'Selene Minerales', 'Regolito Austral', 'Cráter Norte'], consume: ['víveres', 'repuestos de maquinaria', 'oxígeno envasado'], produce: ['ilmenita refinada', 'regolito sinterizado'] },
  { rubro: 'investigación', sitio: 'luna', nombres: ['Laboratorios Ceres', 'Instituto Faustini', 'Observatorio Tsiolkovski'], consume: ['reactivos', 'instrumental de laboratorio', 'víveres'], produce: ['muestras geológicas', 'cristales cultivados'] },
  { rubro: 'agricultura', sitio: 'luna', nombres: ['Agrícola Marte Verde', 'Invernaderos Shackleton', 'Huertas del Mare'], consume: ['fertilizantes', 'semillas', 'filtros de agua'], produce: ['alimentos frescos', 'fibra vegetal'] },
  { rubro: 'manufactura', sitio: 'tierra', nombres: ['Fábrica Gagarin', 'Talleres Korolev', 'Aleaciones del Sur'], consume: ['titanio lunar', 'helio-3 envasado'], produce: ['piezas mecanizadas', 'paneles solares'] },
  { rubro: 'distribución', sitio: 'tierra', nombres: ['Distribuidora Tycho', 'Almacenes Copérnico', 'Cargas del Plata'], consume: ['vidrio lunar', 'muestras para subasta'], produce: ['encomiendas para las colonias', 'medicamentos'] },
];
const CULTURAS: readonly string[] = [
  'Dura y directa. Compra rápido, regatea el precio y espera cumplimiento.',
  'Metódica y exigente con los plazos; paga bien lo que necesita.',
  'Paciente y cercana. Prefiere proveedores de confianza y paga al recibir.',
  'Apurada y desordenada. Cambia de idea, pero paga puntual.',
  'Académica y cuidadosa con lo frágil. Valora el trato antes que el precio.',
  'Industrial y fría. Compra por volumen y exige entregas escalonadas.',
];
/** Días de reserva con los que un cliente empieza a pedir (el motor usa la misma cuenta). */
const DIAS_DE_RESERVA_QUE_YA_ES_POCA = 9;
export const MAX_BIENES_POR_LADO = 3;

const limpio = (x: unknown, max: number): string | null => {
  if (typeof x !== 'string') return null;
  const t = x.replace(/\s+/g, ' ').trim();
  return t.length >= 2 && t.length <= max && !/[<>{}]/.test(t) ? t : null;
};

/** Lo que propuso la IA, ya validado: textos cortos, nombres distintos y al menos una cosa que mover. Lo que no sirve se descarta. */
export function clientesPropuestosValidos(x: unknown, nombresOcupados: readonly string[] = []): readonly ClientePropuesto[] {
  if (!Array.isArray(x)) return [];
  const usados = new Set(nombresOcupados.map((n) => n.trim().toLowerCase()));
  const bienes = (v: unknown): string[] => (Array.isArray(v) ? [...new Set(v.map((b) => limpio(b, 60)).filter((b): b is string => b !== null))].slice(0, MAX_BIENES_POR_LADO) : []);
  const salida: ClientePropuesto[] = [];
  for (const c of x as Record<string, unknown>[]) {
    const nombre = limpio(c?.['nombre'], 40);
    const rubro = limpio(c?.['rubro'], 40);
    const cultura = limpio(c?.['cultura'], 240);
    const sitio = c?.['sitio'] === 'luna' || c?.['sitio'] === 'tierra' ? c['sitio'] : null;
    const consume = bienes(c?.['consume']);
    const produce = bienes(c?.['produce']).filter((b) => !consume.includes(b));
    if (!nombre || !rubro || !cultura || !sitio || (!consume.length && !produce.length) || usados.has(nombre.toLowerCase())) continue;
    usados.add(nombre.toLowerCase());
    salida.push({ nombre, rubro, cultura, sitio, consume, produce });
  }
  return salida.slice(0, 6);
}

export interface ClienteNacido extends ClientePropuesto {
  readonly comercio: ComercioDeCliente;
}

/** Sortea `cantidad` clientes; los que la IA no haya propuesto salen de los arquetipos. Al menos uno arranca con poca reserva. */
export function sortearClientes(azarInicial: EstadoAzar, cantidad: number, propuestos: readonly ClientePropuesto[] = []): { readonly clientes: readonly ClienteNacido[]; readonly azar: EstadoAzar } {
  let azar = azarInicial;
  const entre = (a: number, b: number): number => {
    const s = enteroEntre(azar, a, b);
    azar = s.azar;
    return s.valor;
  };
  const de = <T,>(lista: readonly T[]): T => lista[entre(0, lista.length - 1)]!;
  const algunos = (lista: readonly string[]): string[] => {
    const n = entre(1, Math.min(2, lista.length));
    const quedan = [...lista];
    return Array.from({ length: n }, () => quedan.splice(entre(0, quedan.length - 1), 1)[0]!);
  };
  const arquetipos = [...ARQUETIPOS];
  const quienes: ClientePropuesto[] = propuestos.slice(0, cantidad);
  const usados = new Set(quienes.map((c) => c.nombre));
  while (quienes.length < cantidad) {
    const a = arquetipos.length ? arquetipos.splice(entre(0, arquetipos.length - 1), 1)[0]! : de(ARQUETIPOS);
    const libres = a.nombres.filter((n) => !usados.has(n));
    const nombre = libres.length ? de(libres) : `${a.nombres[0]} ${quienes.length + 1}`;
    usados.add(nombre);
    quienes.push({ nombre, rubro: a.rubro, cultura: de(CULTURAS), sitio: a.sitio, consume: algunos(a.consume), produce: algunos(a.produce) });
  }
  // Uno (el primero que consume algo) nace con poca reserva, así hay un primer pedido sin inventarlo.
  const conPocaReserva = quienes.findIndex((c) => c.consume.length > 0);
  const clientes = quienes.map((c, i): ClienteNacido => {
    const consume = c.consume.map((nombre, j): BienDeCliente => {
      const porDia = entre(3, 12) * 10;
      const dias = i === conPocaReserva && j === 0 ? DIAS_DE_RESERVA_QUE_YA_ES_POCA : entre(13, 30);
      return { nombre, porDia, capacidadKg: porDia * entre(35, 45), inicialKg: porDia * dias };
    });
    const produce = c.produce.map((nombre): BienDeCliente => {
      const porDia = entre(3, 16) * 10;
      const capacidadKg = porDia * entre(15, 25);
      return { nombre, porDia, capacidadKg, inicialKg: Math.round((capacidadKg * entre(10, 60)) / 100) };
    });
    return { ...c, comercio: { consume, produce, pedidoMinKg: entre(3, 6) * 50, pedidoMaxKg: entre(12, 18) * 50 } };
  });
  return { clientes, azar };
}
