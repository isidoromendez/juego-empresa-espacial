/** Puerto del modelo de lenguaje del proveedor. Devuelve el JSON ya parseado; el proveedor lo valida. */
export interface ModeloDeLenguaje {
  generar(pedido: { readonly sistema: string; readonly usuario: string; readonly limiteTokensSalida: number }): Promise<unknown>;
}
