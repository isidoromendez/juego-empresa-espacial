/** Tablero de costo de IA (PR 8.4): resume los contadores diarios `usuarios/{uid}/usoIA/{día}`. Funciones puras. */
export interface UsoDelDia {
  readonly dia: string;
  readonly llamadas: number;
  readonly tokensEntrada: number;
  readonly tokensSalida: number;
  readonly ms: number;
}

/** (propuesta) Dólares por millón de tokens del modelo en uso. Son una estimación: verificar contra la tarifa vigente de Google. */
export const PRECIO_POR_MILLON = { entrada: 0.1, salida: 0.4 } as const;

export const costoEstimado = (u: Pick<UsoDelDia, 'tokensEntrada' | 'tokensSalida'>): number =>
  (u.tokensEntrada * PRECIO_POR_MILLON.entrada + u.tokensSalida * PRECIO_POR_MILLON.salida) / 1_000_000;

export function usoDeDocumento(dia: string, d: Record<string, unknown> | undefined): UsoDelDia {
  const n = (k: string): number => (typeof d?.[k] === 'number' && Number.isFinite(d[k] as number) ? Math.max(0, d[k] as number) : 0);
  return { dia, llamadas: n('llamadas'), tokensEntrada: n('tokensEntrada'), tokensSalida: n('tokensSalida'), ms: n('ms') };
}

export interface ResumenDeUso {
  readonly llamadas: number;
  readonly tokens: number;
  readonly costo: number;
  /** Promedio de espera por llamada, en ms (0 si no hubo). */
  readonly msPorLlamada: number;
}

export function resumir(dias: readonly UsoDelDia[]): ResumenDeUso {
  const llamadas = dias.reduce((a, d) => a + d.llamadas, 0);
  const ms = dias.reduce((a, d) => a + d.ms, 0);
  return {
    llamadas,
    tokens: dias.reduce((a, d) => a + d.tokensEntrada + d.tokensSalida, 0),
    costo: dias.reduce((a, d) => a + costoEstimado(d), 0),
    msPorLlamada: llamadas > 0 ? Math.round(ms / llamadas) : 0,
  };
}

export const textoDeCosto = (usd: number): string => (usd < 0.01 ? 'menos de US$ 0,01' : `US$ ${usd.toFixed(2).replace('.', ',')}`);
