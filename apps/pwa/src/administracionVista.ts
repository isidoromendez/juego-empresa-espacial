import type { MiembroAdmin } from '@light-delay/modelo';

export const horaDeAdmin = (ms: number): string => new Date(ms).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', dateStyle: 'short', timeStyle: 'short' });

/** Un renglón por cosa que el miembro tiene pendiente, en castellano, para leer de un vistazo. Función pura. */
export function renglonesDelMiembro(m: MiembroAdmin): readonly string[] {
  const renglones: string[] = [];
  if (m.despertadorVencido) renglones.push(`Despertador vencido sin atender (le tocaba ${horaDeAdmin(m.despertadorVencido.hastaMs)})${m.despertadorVencido.nota ? `: "${m.despertadorVencido.nota}"` : ''}`);
  for (const d of m.despertadoresPendientes) {
    renglones.push(`Despierta el ${horaDeAdmin(d.enMs)}${d.nota ? `: "${d.nota}"` : ' (sin nota)'}`);
    for (const t of d.tambien) renglones.push(`  + "${t.nota}" (la había pedido para el ${horaDeAdmin(t.pedidaMs)})`);
  }
  if (m.entradasSinVer) renglones.push('Tiene novedades en su bandeja que todavía no se le contaron');
  if (m.sinDespertar) renglones.push(`Por qué no se lo despertó: ${m.sinDespertar}`);
  if (renglones.length === 0) renglones.push('No tiene nada pendiente: ningún despertador ni novedades sin ver');
  return renglones;
}

/** Cuánto se atrasó el mundo respecto de la hora del servidor, en minutos (si es grande, el segundo plano no está corriendo). */
export const atrasoEnMinutos = (ahoraMs: number, avanzadoHastaMs: number): number => Math.max(0, Math.round((ahoraMs - avanzadoHastaMs) / 60_000));
