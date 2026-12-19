import { getMessaging } from 'firebase-admin/messaging';
import type { AvisoPush, Notificador, ResultadoDeEnvio } from '../../puertos/avisos.js';

const INVALIDOS = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token', 'messaging/invalid-argument']);

/**
 * Manda por FCM mensajes de solo datos: el service worker de la PWA arma la notificación, así el texto,
 * la etiqueta (que agrupa) y el enlace son los mismos en todas las plataformas.
 */
export class NotificadorFcm implements Notificador {
  async enviar(tokens: readonly string[], aviso: AvisoPush): Promise<ResultadoDeEnvio> {
    if (tokens.length === 0) return { invalidos: [], aceptados: 0, errores: [] };
    const r = await getMessaging().sendEachForMulticast({
      tokens: [...tokens],
      data: { titulo: aviso.titulo, texto: aviso.texto, etiqueta: aviso.etiqueta, enlace: aviso.enlace, ...(aviso.imagen ? { imagen: aviso.imagen } : {}) },
      webpush: { headers: { Urgency: 'high', TTL: '21600' } },
    });
    const invalidos = r.responses.flatMap((x, i) => (!x.success && x.error && INVALIDOS.has(x.error.code) ? [tokens[i]!] : []));
    // Los códigos de error (no los tokens) quedan en el ítem de la bandeja y en el registro, para poder diagnosticar.
    const errores = [...new Set(r.responses.flatMap((x) => (!x.success && x.error ? [x.error.code] : [])))];
    if (errores.length) console.warn(JSON.stringify({ fcm: 'envio-con-errores', tokens: tokens.length, aceptados: r.successCount, errores }));
    return { invalidos, aceptados: r.successCount, errores };
  }
}
