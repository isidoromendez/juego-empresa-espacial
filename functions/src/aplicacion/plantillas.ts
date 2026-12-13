/**
 * Plantillas de rubro (docs/modulos.md). Las tres hechas a mano salen de acá; cualquier otro rubro lo arma la IA
 * eligiendo del catálogo cerrado, y si falla se usa una plantilla genérica. Funciones puras.
 */
import { MODULOS_DE_OPERACIONES, PlantillaDeRubro } from '@light-delay/modelo';

type SinOrigen = Omit<PlantillaDeRubro, 'origen' | 'rubro'>;

const MANUALES: Readonly<Record<string, SinOrigen>> = {
  logistica: { nombres: { trabajo: 'viaje', trabajos: 'viajes', activo: 'nave', activos: 'naves' }, modulos: ['mapa-orbital', 'trayectoria', 'linea-de-tiempo'], tiposDeTrabajo: ['carga', 'pasajeros'] },
  'taller y astillero': { nombres: { trabajo: 'orden', trabajos: 'órdenes', activo: 'bahía', activos: 'bahías' }, modulos: ['grilla-de-bahias', 'diagnostico', 'linea-de-tiempo'], tiposDeTrabajo: ['revisión', 'reparación', 'reacondicionamiento'] },
  'mineria lunar': { nombres: { trabajo: 'campaña', trabajos: 'campañas', activo: 'excavadora', activos: 'excavadoras' }, modulos: ['produccion', 'inventario', 'linea-de-tiempo'], tiposDeTrabajo: ['extracción de hielo', 'extracción de regolito'] },
};

const GENERICA: SinOrigen = { nombres: { trabajo: 'trabajo', trabajos: 'trabajos', activo: 'activo', activos: 'activos' }, modulos: ['telemetria', 'linea-de-tiempo'], tiposDeTrabajo: ['encargo'] };

const clave = (rubro: string): string =>
  rubro.normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

/** ¿Es uno de los tres rubros hechos a mano? Entonces no hace falta la IA. */
export function plantillaManual(rubro: string): PlantillaDeRubro | null {
  const p = MANUALES[clave(rubro)];
  return p ? { rubro, ...p, origen: 'manual' } : null;
}

export function plantillaGenerica(rubro: string): PlantillaDeRubro {
  return { rubro, ...GENERICA, origen: 'respaldo' };
}

/** Valida lo que contestó la IA contra el esquema y el catálogo: descarta módulos fuera del catálogo y repetidos; `null` si no queda algo usable. */
export function plantillaDesdeIA(rubro: string, cruda: { nombres: SinOrigen['nombres']; modulos: readonly string[]; tiposDeTrabajo: readonly string[] }): PlantillaDeRubro | null {
  const permitidos = new Set<string>(MODULOS_DE_OPERACIONES);
  const modulos = [...new Set(cruda.modulos.map((m) => m.trim()))].filter((m) => permitidos.has(m)).slice(0, 5);
  const limpiar = (t: string): string => t.replace(/[<>{}\n\r]/g, ' ').trim().toLowerCase();
  const r = PlantillaDeRubro.safeParse({
    rubro,
    nombres: { trabajo: limpiar(cruda.nombres.trabajo), trabajos: limpiar(cruda.nombres.trabajos), activo: limpiar(cruda.nombres.activo), activos: limpiar(cruda.nombres.activos) },
    modulos,
    tiposDeTrabajo: cruda.tiposDeTrabajo.map(limpiar).filter((t) => t.length >= 2).slice(0, 4),
    origen: 'ia',
  });
  return r.success ? r.data : null;
}
