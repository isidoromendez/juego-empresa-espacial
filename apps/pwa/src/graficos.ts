/** Lo que se calcula para los gráficos de Operaciones. Funciones puras, sin Firebase ni dibujo. */

export interface PuntoDeCaja {
  readonly enMs: number;
  readonly caja: number;
}
export interface Flujo {
  readonly enMs: number;
  readonly ingresos: number;
  readonly gastos: number;
}
export interface Hecho {
  readonly enMs: number;
  readonly personaId: string;
  readonly nombre: string;
  readonly puesto: string;
  readonly que: string;
}
export interface Actividad {
  readonly cajas: readonly PuntoDeCaja[];
  readonly flujos: readonly Flujo[];
  readonly hechos: readonly Hecho[];
}

const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
const txt = (v: unknown): string | null => (typeof v === 'string' && v ? v : null);

/** Lee los documentos de `actividad`; lo que no tiene la forma esperada se descarta. Sale por hora, de lo más viejo a lo más nuevo. */
export function leerActividad(docs: readonly unknown[]): Actividad {
  const cajas: PuntoDeCaja[] = [];
  const flujos: Flujo[] = [];
  const hechos: Hecho[] = [];
  for (const d of docs) {
    if (typeof d !== 'object' || d === null) continue;
    const r = d as Record<string, unknown>;
    const enMs = num(r['enMs']);
    if (enMs === null) continue;
    if (r['tipo'] === 'caja') {
      const caja = num(r['caja']);
      if (caja !== null) cajas.push({ enMs, caja });
    } else if (r['tipo'] === 'flujo') {
      flujos.push({ enMs, ingresos: num(r['ingresos']) ?? 0, gastos: num(r['gastos']) ?? 0 });
    } else if (r['tipo'] === 'hecho') {
      const personaId = txt(r['personaId']);
      const nombre = txt(r['nombre']);
      const que = txt(r['que']);
      if (personaId && nombre && que) hechos.push({ enMs, personaId, nombre, puesto: txt(r['puesto']) ?? '', que });
    }
  }
  const porHora = <T extends { readonly enMs: number }>(a: T[]): T[] => a.sort((x, y) => x.enMs - y.enMs);
  return { cajas: porHora(cajas), flujos: porHora(flujos), hechos: porHora(hechos) };
}

const DIA = 86_400_000;

export interface Tendencia {
  readonly tipo: 'sube' | 'baja' | 'estable' | 'sin-datos';
  /** Cuánto cambió la caja en la ventana, en créditos. */
  readonly cambio: number;
  /** Cuánto cambió en porcentaje de la caja de antes (o `null` si no se puede calcular). */
  readonly porcentaje: number | null;
}

/** Cómo viene la caja: se compara con la que había hace `ventanaDias` (o la más vieja que haya registrada). Un cambio de menos del 2 % es "estable". */
export function tendenciaDeCaja(puntos: readonly PuntoDeCaja[], cajaActual: number | null, ahoraMs: number, ventanaDias = 30): Tendencia {
  if (cajaActual === null || puntos.length === 0) return { tipo: 'sin-datos', cambio: 0, porcentaje: null };
  const corte = ahoraMs - ventanaDias * DIA;
  const antes = [...puntos].reverse().find((p) => p.enMs <= corte) ?? puntos[0]!;
  const cambio = Math.round(cajaActual - antes.caja);
  const porcentaje = antes.caja > 0 ? (cambio / antes.caja) * 100 : null;
  const chico = porcentaje !== null ? Math.abs(porcentaje) < 2 : cambio === 0;
  return { tipo: chico ? 'estable' : cambio > 0 ? 'sube' : 'baja', cambio, porcentaje };
}

export type NivelDeEstado = 'critico' | 'atencion' | 'estable' | 'creciendo';

/** (propuesta) El estado general de la empresa: pesa primero cuánto alcanza la caja y después hacia dónde va. */
export function estadoGeneral(meses: number | null, tendencia: Tendencia): { readonly nivel: NivelDeEstado; readonly titulo: string; readonly detalle: string } {
  if (meses !== null && meses < 1) return { nivel: 'critico', titulo: 'Crítico', detalle: 'La caja no llega a cubrir un mes de gastos.' };
  if (meses !== null && meses < 3) return { nivel: 'atencion', titulo: 'Ajustado', detalle: 'La caja cubre menos de tres meses de gastos.' };
  if (tendencia.tipo === 'baja') return { nivel: 'atencion', titulo: 'En baja', detalle: 'La caja viene bajando en el último mes.' };
  if (tendencia.tipo === 'sube') return { nivel: 'creciendo', titulo: 'Creciendo', detalle: 'La caja viene subiendo en el último mes.' };
  return { nivel: 'estable', titulo: 'Estable', detalle: tendencia.tipo === 'sin-datos' ? 'Todavía no hay historia para saber hacia dónde va.' : 'La caja se mantiene.' };
}

export interface Cubeta {
  readonly desdeMs: number;
  readonly ingresos: number;
  readonly gastos: number;
}

/** Ingresos y gastos por día (si hay menos de dos semanas de historia) o por semana: las últimas `cantidad` cubetas, la última es la actual. */
export function agruparFlujos(flujos: readonly Flujo[], ahoraMs: number, cantidad = 8): { readonly paso: 'día' | 'semana'; readonly cubetas: readonly Cubeta[] } {
  const primero = flujos[0]?.enMs ?? ahoraMs;
  const paso = ahoraMs - primero <= 14 * DIA ? 'día' : 'semana';
  const largo = paso === 'día' ? DIA : 7 * DIA;
  const n = paso === 'día' ? 7 : cantidad;
  const cubetas: { desdeMs: number; ingresos: number; gastos: number }[] = Array.from({ length: n }, (_, i) => ({ desdeMs: ahoraMs - (n - i) * largo, ingresos: 0, gastos: 0 }));
  for (const f of flujos) {
    const hacia = Math.floor((ahoraMs - f.enMs) / largo);
    const c = cubetas[n - 1 - hacia];
    if (hacia >= 0 && hacia < n && c) {
      c.ingresos += f.ingresos;
      c.gastos += f.gastos;
    }
  }
  return { paso, cubetas };
}

export interface ActividadDeMiembro {
  readonly personaId: string;
  readonly nombre: string;
  readonly puesto: string;
  readonly total: number;
  readonly porQue: readonly { readonly que: string; readonly veces: number }[];
}

/** Cuántas cosas hizo cada miembro y cuáles, de quien más hizo a quien menos. */
export function contarHechos(hechos: readonly Hecho[]): ActividadDeMiembro[] {
  const porPersona = new Map<string, { nombre: string; puesto: string; que: Map<string, number> }>();
  for (const h of hechos) {
    const x = porPersona.get(h.personaId) ?? { nombre: h.nombre, puesto: h.puesto, que: new Map<string, number>() };
    x.que.set(h.que, (x.que.get(h.que) ?? 0) + 1);
    porPersona.set(h.personaId, x);
  }
  return [...porPersona.entries()]
    .map(([personaId, x]) => ({
      personaId,
      nombre: x.nombre,
      puesto: x.puesto,
      total: [...x.que.values()].reduce((t, n) => t + n, 0),
      porQue: [...x.que.entries()].map(([que, veces]) => ({ que, veces })).sort((a, b) => b.veces - a.veces || a.que.localeCompare(b.que)),
    }))
    .sort((a, b) => b.total - a.total || a.nombre.localeCompare(b.nombre, 'es'));
}

const ETIQUETAS: Readonly<Record<string, string>> = {
  'acepto-pedido': 'aceptó pedidos',
  'cargo-combustible': 'cargó combustible',
  'le-escribio-a-un-contacto': 'escribió a contactos',
  'mando-de-vuelta-la-nave': 'mandó de vuelta la nave',
  'pago-un-prestamo': 'pagó préstamos',
  'pidio-un-prestamo': 'pidió préstamos',
  'compro-una-nave': 'compró naves',
  'alquilo-una-nave': 'alquiló naves',
  'mensaje-de-companero': 'escribió a compañeros',
  'parte-de-miembro': 'te informó',
  'consulta-de-miembro': 'te consultó',
};

/** Lo que hizo, en palabras. Lo que no tiene frase propia se lee del mismo texto, sin guiones. */
export const etiquetaDeHecho = (que: string): string => ETIQUETAS[que] ?? que.replace(/-/g, ' ');

export interface Dibujo {
  /** Los puntos de la línea, ya en coordenadas del dibujo. */
  readonly puntos: readonly { readonly x: number; readonly y: number }[];
  readonly minimo: number;
  readonly maximo: number;
}

/** Pasa una serie de la caja a coordenadas de un dibujo de `ancho` por `alto` con `margen` alrededor. El eje X va de la primera hora a `hastaMs`. */
export function dibujarLinea(serie: readonly PuntoDeCaja[], hastaMs: number, ancho: number, alto: number, margen: number): Dibujo {
  if (serie.length === 0) return { puntos: [], minimo: 0, maximo: 0 };
  const desde = serie[0]!.enMs;
  const minimo = Math.min(...serie.map((p) => p.caja));
  const maximo = Math.max(...serie.map((p) => p.caja));
  const lapso = Math.max(1, hastaMs - desde);
  const rango = maximo - minimo;
  const puntos = serie.map((p) => ({
    x: margen + ((p.enMs - desde) / lapso) * (ancho - 2 * margen),
    y: rango === 0 ? alto / 2 : margen + (1 - (p.caja - minimo) / rango) * (alto - 2 * margen),
  }));
  return { puntos, minimo, maximo };
}
