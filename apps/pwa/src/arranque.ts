/** Tiempos del arranque (para el diagnóstico): cuánto tardó cada paso desde que cargó la página. */
const marcas = new Map<string, number>();

export function marcar(paso: string): void {
  if (!marcas.has(paso)) marcas.set(paso, Math.round(performance.now()));
}

export function tiemposDeArranque(): readonly { readonly paso: string; readonly ms: number }[] {
  return [...marcas].map(([paso, ms]) => ({ paso, ms }));
}
