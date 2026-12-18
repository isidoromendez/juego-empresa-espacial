/** Hace `tarea`; si falla, espera `esperaMs` y la repite una vez. Si vuelve a fallar, tira el segundo error. */
export async function conUnReintento<T>(tarea: () => Promise<T>, esperaMs: number, esperar: (ms: number) => Promise<void> = (ms) => new Promise((r) => setTimeout(r, ms))): Promise<T> {
  try {
    return await tarea();
  } catch {
    await esperar(esperaMs);
    return tarea();
  }
}
