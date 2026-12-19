/**
 * Ecosistema del mundo (etapa 8.2): los nombres de las empresas simuladas y de la persona de contacto
 * de Selene. Los pone la IA al crear la partida (o una lista a mano si la IA no está); los números
 * (capital, sueldos, pagos) los sigue poniendo el motor, así la economía cierra igual en todos los mundos.
 */
import { nuevoAzar, enteroEntre } from '@light-delay/comun';

export interface Ecosistema {
  /** Nombre de la empresa de transporte orbital simulada. */
  readonly orbital: string;
  readonly selene: { readonly empresa: string; readonly jefa: string };
}

const EMPRESAS_ORBITALES = ['Orbital Sur', 'Transportes Kármán', 'Astra Cargo', 'Vía Láctea Logística', 'Cinturón Austral', 'Perigeo S.A.'];
const EMPRESAS_MINERAS = ['Selene Minerales', 'Regolito Austral', 'Mare Tranquilo Minería', 'Cráter Norte S.A.', 'Helio-3 del Plata', 'Terra Lunar'];
const JEFAS = ['Hana Okafor', 'Inés Almada', 'Priya Raman', 'Lucía Montenegro', 'Amara Diallo', 'Carla Beltrán'];

const limpio = (x: unknown): string | null => {
  if (typeof x !== 'string') return null;
  const t = x.replace(/\s+/g, ' ').trim();
  return t.length >= 2 && t.length <= 40 && !/[<>{}\n]/.test(t) ? t : null;
};

/** Valida lo que devolvió la IA: textos cortos y sin marcas raras, y empresas con nombres distintos. */
export function normalizarEcosistema(x: unknown): Ecosistema | null {
  const o = x as { orbital?: unknown; selene?: { empresa?: unknown; jefa?: unknown } } | null;
  const orbital = limpio(o?.orbital);
  const empresa = limpio(o?.selene?.empresa);
  const jefa = limpio(o?.selene?.jefa);
  if (!orbital || !empresa || !jefa || orbital.toLowerCase() === empresa.toLowerCase()) return null;
  return { orbital, selene: { empresa, jefa } };
}

/** Elección determinística por semilla (con un azar propio: no altera el azar del mundo). */
export function ecosistemaPorDefecto(semilla: number): Ecosistema {
  let azar = nuevoAzar(semilla + 7919);
  const elegir = (lista: readonly string[]): string => {
    const s = enteroEntre(azar, 0, lista.length - 1);
    azar = s.azar;
    return lista[s.valor]!;
  };
  return { orbital: elegir(EMPRESAS_ORBITALES), selene: { empresa: elegir(EMPRESAS_MINERAS), jefa: elegir(JEFAS) } };
}
