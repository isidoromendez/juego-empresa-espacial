/**
 * Lo que un miembro le dice a su jefe o jefa por su propia iniciativa (al despertarse por su despertador o por su bandeja)
 * va a Hoy como novedad y además llega al chat de ese miembro, con la demora de señal de donde esté (como cualquier mensaje suyo),
 * más el aviso push que sale cuando llega. Si prometió "te llamo", se lo dice donde se lo pidieron.
 */
import { EMPRESA_DEL_JUGADOR, type Json, type Nucleo, idDeCanal, llegadaEntre } from '@light-delay/motor';
import type { Anexo } from '../puertos/repositorioMundo.js';
import { itemParaAvisar, recortar } from './avisos.js';

const TIPOS_QUE_VAN_AL_CHAT: ReadonlySet<string> = new Set(['parte-de-miembro', 'consulta-de-miembro']);

export function mensajesAlChat(
  nucleo: Nucleo,
  personaId: string,
  clave: string,
  ahoraMs: number,
  salidas: readonly { readonly tipo: string; readonly datos?: unknown }[],
): { readonly anexos: readonly Anexo[]; readonly avisos: readonly Json[] } {
  const persona = nucleo.mundo.personas[personaId];
  const anexos: Anexo[] = [];
  const avisos: Json[] = [];
  salidas.forEach((s, i) => {
    const d = (s.datos ?? {}) as Record<string, Json>;
    const texto = typeof d['texto'] === 'string' ? d['texto'].trim() : '';
    if (!persona || !TIPOS_QUE_VAN_AL_CHAT.has(s.tipo) || d['personaId'] !== personaId || !texto) return;
    const rxMs = llegadaEntre(nucleo, personaId, 'jugador', ahoraMs);
    const canalId = idDeCanal(personaId);
    anexos.push({
      ruta: `empresas/${EMPRESA_DEL_JUGADOR}/canales/${canalId}/mensajes/ini-${clave}-${i}`.slice(0, 400),
      datos: { de: 'persona', texto, txMs: ahoraMs, rxMs, ackMs: rxMs, demoraMs: rxMs - ahoraMs, visibleDesde: rxMs },
      marcasDeTiempo: ['visibleDesde'],
    });
    avisos.push(itemParaAvisar('mensaje-de-persona', { canalId, nombre: persona.nombre, texto: recortar(texto) }, ahoraMs, ahoraMs, rxMs));
  });
  return { anexos, avisos };
}
