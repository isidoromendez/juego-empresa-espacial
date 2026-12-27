/** Tablero económico del administrador (solo lectura): cuánta plata hay en cada tipo de organización y si el total se conserva. */
import { TOTAL_DE_CREDITOS_DEL_MUNDO } from '@light-delay/contrato';
import type { Organizacion } from '@light-delay/organizaciones';

export interface FilaDeTablero {
  readonly etiqueta: string;
  readonly valor: string;
}

const plata = (n: number): string => Math.round(n).toLocaleString('es-AR');

/** `enPersonas` es la plata que tienen las personas en sus cuentas personales (los sueldos que cobraron salen de la caja de la empresa y entran ahí). */
export function tableroEconomico(organizaciones: readonly Organizacion[], enPersonas = 0): { readonly total: number; readonly conservado: boolean; readonly filas: readonly FilaDeTablero[] } {
  const total = organizaciones.reduce((s, o) => s + o.caja, 0) + enPersonas;
  const porFuncion = new Map<string, number>();
  for (const o of organizaciones) porFuncion.set(o.funcion, (porFuncion.get(o.funcion) ?? 0) + o.caja);
  const conservado = Math.abs(total - TOTAL_DE_CREDITOS_DEL_MUNDO) < 1;
  return {
    total,
    conservado,
    filas: [
      { etiqueta: 'Créditos en el mundo', valor: `${plata(total)} de ${plata(TOTAL_DE_CREDITOS_DEL_MUNDO)} (${conservado ? 'se conserva' : 'NO CIERRA: diferencia ' + plata(total - TOTAL_DE_CREDITOS_DEL_MUNDO)})` },
      ...(enPersonas > 0 ? [{ etiqueta: 'cuentas de las personas', valor: plata(enPersonas) }] : []),
      ...[...porFuncion.entries()].sort((a, b) => b[1] - a[1]).map(([f, v]) => ({ etiqueta: f, valor: plata(v) })),
      ...[...organizaciones].sort((a, b) => b.caja - a.caja).map((o) => ({ etiqueta: `${o.nombre} (${o.id})`, valor: plata(o.caja) })),
    ],
  };
}
