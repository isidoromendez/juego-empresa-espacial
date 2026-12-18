/**
 * Pasada del segundo plano: busca mundos con eventos vencidos (no hibernados) y los avanza,
 * uno por uno, con un tope por pasada. Una falla en un mundo no frena a los demás.
 * (propuesta) Para el MVP se procesa directo desde el programador; Cloud Tasks (`colaMotor`)
 * queda para cuando haya tantos mundos que una pasada no alcance.
 */
import type { Huella } from '../puertos/huella.js';
import type { ConsultaMundos, RepositorioMundo } from '../puertos/repositorioMundo.js';
import { avanzarEnSegundoPlano, mundosParaAvanzar } from './avance.js';
import { type DepsDeLectura, leerMundo } from './lecturaDelMiembro.js';
import { type ConfiguracionDelMotor, CONFIGURACION_POR_DEFECTO } from './configuracion.js';

export const TOPE_POR_PASADA = 50;

export interface ResumenDePasada {
  readonly candidatos: number;
  readonly avanzados: number;
  readonly fallidos: readonly string[];
  /** Lecturas de la IA aplicadas en esta pasada. */
  readonly lecturas: number;
}

export async function pasadaDelMotor(
  repo: RepositorioMundo & ConsultaMundos,
  huella: Huella,
  ahoraMs: number,
  config: ConfiguracionDelMotor = CONFIGURACION_POR_DEFECTO,
  tope = TOPE_POR_PASADA,
  /** Con esto, después de avanzar cada mundo se hacen las lecturas con IA que le toquen. Sin esto, no hay lecturas. */
  lectura?: DepsDeLectura,
): Promise<ResumenDePasada> {
  const pendientes = await mundosParaAvanzar(repo, ahoraMs, config);
  const fallidos: string[] = [];
  let avanzados = 0;
  let lecturas = 0;
  for (const m of pendientes.slice(0, tope)) {
    try {
      await avanzarEnSegundoPlano(repo, huella, m.mundoId, m.proximoEventoMs, ahoraMs);
      avanzados++;
      if (lectura) lecturas += await leerMundo(lectura, repo, huella, m.mundoId, ahoraMs);
    } catch {
      fallidos.push(m.mundoId);
    }
  }
  return { candidatos: pendientes.length, avanzados, fallidos, lecturas };
}
