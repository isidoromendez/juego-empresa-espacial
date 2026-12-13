import { getMessaging } from 'firebase-admin/messaging';
import type { AvisoPush, Notificador } from '../../puertos/avisos.js';

const INVALIDOS = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

/**
 * Manda por FCM mensajes de solo datos: el service worker de la PWA arma la notificación, así el texto,
 * la etiqueta (que agrupa) y el enlace son los mismos en todas las plataformas.
 */
export class NotificadorFcm implements Notificador {
  async enviar(tokens: readonly string[], aviso: AvisoPush): Promise<{ readonly invalidos: readonly string[] }> {
    if (tokens.length === 0) return { invalidos: [] };
    const r = await getMessaging().sendEachForMulticast({
      tokens: [...tokens],
      data: { titulo: aviso.titulo, texto: aviso.texto, etiqueta: aviso.etiqueta, enlace: aviso.enlace, ...(aviso.imagen ? { imagen: aviso.imagen } : {}) },
      webpush: { headers: { Urgency: 'high', TTL: '21600' } },
    });
    const invalidos = r.responses.flatMap((x, i) => (!x.success && x.error && INVALIDOS.has(x.error.code) ? [tokens[i]!] : []));
    return { invalidos };
  }
}
