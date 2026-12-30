/**
 * Pasada del segundo plano: busca mundos con eventos vencidos (no hibernados) y los avanza,
 * uno por uno, con un tope por pasada. Una falla en un mundo no frena a los demás.
 * (propuesta) Para el MVP se procesa directo desde el programador; Cloud Tasks (`colaMotor`)
 * queda para cuando haya tantos mundos que una pasada no alcance.
 */
import { TOPE_POR_PASADA } from '@light-delay/contrato';
import { enMundo } from '../puertos/contextoDeMundo.js';
export { TOPE_POR_PASADA };
import type { Huella } from '../puertos/huella.js';
import type { ConsultaMundos, RepositorioMundo } from '../puertos/repositorioMundo.js';
import type { BandejaDeEventos } from '../puertos/bandejaDeEventos.js';
import { despertarPorBandeja } from './bandejaDespierta.js';
import { MINUTOS_ENTRE_REVISIONES_DE_AGENDA, avanzarEnSegundoPlano, completarAgendaEnSegundoPlano, mundosParaAvanzar, mundosQuietosParaCompletarAgenda } from './avance.js';
import { type DepsDeEnrutador, enrutarMundo } from './enrutador.js';
import { contactosConIniciativa, contactosResponden } from './contactosResponden.js';
import { type DepsDeGerente, despertarGerentes } from './gerenteDespierta.js';
import { type DepsDeLectura, leerMundo } from './lecturaDelMiembro.js';
import { type ConfiguracionDelMotor, CONFIGURACION_POR_DEFECTO } from './configuracion.js';


export interface ResumenDePasada {
  readonly candidatos: number;
  readonly avanzados: number;
  readonly fallidos: readonly string[];
  /** Lecturas de la IA aplicadas en esta pasada. */
  readonly lecturas: number;
  /** Decisiones de gerentes despertados que se aplicaron en esta pasada. */
  readonly decisiones: number;
  /** Entradas que el router puso en las bandejas de los miembros en esta pasada. */
  readonly entradas: number;
  /** Miembros despertados por lo que les llegó a su bandeja en esta pasada. */
  readonly despertaresDeBandeja: number;
}

export async function pasadaDelMotor(
  repo: RepositorioMundo & ConsultaMundos,
  huella: Huella,
  ahoraMs: number,
  config: ConfiguracionDelMotor = CONFIGURACION_POR_DEFECTO,
  tope = TOPE_POR_PASADA,
  /** Con esto, después de avanzar cada mundo se hacen las lecturas con IA que le toquen. Sin esto, no hay lecturas. */
  lectura?: DepsDeLectura,
  /** Con esto, los gerentes con pedidos esperando se despiertan a decidir. Sin esto, esos pedidos quedan esperando. */
  gerentes?: DepsDeGerente,
  /** Con esto, los eventos nuevos pasan por el router y llegan a las bandejas de los miembros. Sin esto, quedan registrados sin enrutar. */
  enrutador?: DepsDeEnrutador & { readonly bandeja: BandejaDeEventos },
  /** Si el mundo puede pensar (tiene IA propia válida). Sin esto, todos pueden. Un mundo que no puede sigue avanzando (reloj, viajes, economía) pero no hace lecturas, decisiones, respuestas ni enrutado: queda pausado para lo que necesita IA. */
  iaDelMundo?: (mundoId: string) => Promise<boolean>,
): Promise<ResumenDePasada> {
  const pendientes = await mundosParaAvanzar(repo, ahoraMs, config);
  const fallidos: string[] = [];
  let avanzados = 0;
  let lecturas = 0;
  let decisiones = 0;
  let entradas = 0;
  let despertares = 0;
  /** Una falla del router no cuenta como falla del mundo: el avance ya se hizo y los eventos esperan a la próxima pasada. */
  const enrutar = async (mundoId: string): Promise<void> => {
    if (!enrutador) return;
    entradas += await enrutarMundo(enrutador, repo, mundoId, ahoraMs).catch(() => 0);
    // Lo que les llegó a los miembros los despierta (si hay con qué despertarlos).
    if (gerentes) despertares += await despertarPorBandeja(gerentes, repo, enrutador.bandeja, huella, mundoId, ahoraMs);
  };
  const piensa = async (mundoId: string): Promise<boolean> => (iaDelMundo ? iaDelMundo(mundoId).catch(() => false) : true);
  for (const m of pendientes.slice(0, tope)) {
    try {
      await enMundo(m.mundoId, async () => {
        await avanzarEnSegundoPlano(repo, huella, m.mundoId, m.proximoEventoMs, ahoraMs);
        avanzados++;
        if (!(await piensa(m.mundoId))) return;
        if (lectura) lecturas += await leerMundo(lectura, repo, huella, m.mundoId, ahoraMs);
        if (gerentes) decisiones += await despertarGerentes(gerentes, repo, huella, m.mundoId, ahoraMs, enrutador?.bandeja);
        if (gerentes) despertares += await contactosResponden(gerentes, repo, huella, m.mundoId, ahoraMs);
        if (gerentes) despertares += await contactosConIniciativa(gerentes, repo, huella, m.mundoId, ahoraMs);
        await enrutar(m.mundoId);
      });
    } catch {
      fallidos.push(m.mundoId);
    }
  }
  // Una vez por hora, los mundos quietos (sin nada vencido) reciben lo que les falte en la agenda; no usa IA.
  if (Math.floor(ahoraMs / 60_000) % MINUTOS_ENTRE_REVISIONES_DE_AGENDA < 3) {
    const vistos = new Set(pendientes.map((m) => m.mundoId));
    const quietos = await mundosQuietosParaCompletarAgenda(repo, ahoraMs, vistos, config).catch(() => [] as readonly string[]);
    for (const id of quietos.slice(0, tope)) {
      try {
        await enMundo(id, async () => { await completarAgendaEnSegundoPlano(repo, huella, id, ahoraMs); });
      } catch {
        fallidos.push(id);
      }
    }
  }
  if (enrutador) {
    // Mundos con eventos sin enrutar que no tenían nada vencido en la agenda (por ejemplo, los que dejó una sesión abierta).
    const vistos = new Set(pendientes.slice(0, tope).map((m) => m.mundoId));
    const otros = await repo.mundosConEventosSinEnrutar().catch(() => [] as readonly string[]);
    for (const id of otros.filter((x) => !vistos.has(x)).slice(0, tope)) if (await piensa(id)) await enMundo(id, () => enrutar(id));
  }
  return { candidatos: pendientes.length, avanzados, fallidos, lecturas, decisiones, entradas, despertaresDeBandeja: despertares };
}
