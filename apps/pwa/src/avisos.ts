import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { getMessaging, getToken, isSupported } from 'firebase/messaging';
import { CLAVE_VAPID, app, db } from './firebase.js';

export type EstadoDeAvisos = 'cargando' | 'sin-clave' | 'instalar-en-iphone' | 'no-soportado' | 'bloqueado' | 'por-activar' | 'activados';

const esIphone = (): boolean => /iPhone|iPad|iPod/.test(navigator.userAgent);
const instalada = (): boolean => window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;

/** En qué punto está esta persona para recibir avisos con la app cerrada. */
export async function estadoDeAvisos(): Promise<EstadoDeAvisos> {
  if (!CLAVE_VAPID) return 'sin-clave';
  // En iPhone el push sólo existe con la app instalada en la pantalla de inicio (iOS 16.4 o más).
  if (esIphone() && !instalada()) return 'instalar-en-iphone';
  if (!('Notification' in window) || !('serviceWorker' in navigator) || !(await isSupported().catch(() => false))) return 'no-soportado';
  if (Notification.permission === 'denied') return 'bloqueado';
  return Notification.permission === 'granted' ? 'activados' : 'por-activar';
}

async function idDeDispositivo(token: string): Promise<string> {
  const bytes = new TextEncoder().encode(token);
  const h = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(h)).slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** Pide el permiso (hay que llamarla desde un toque), obtiene el token de FCM y lo guarda para esta persona. */
export async function activarAvisos(uid: string): Promise<EstadoDeAvisos> {
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return permiso === 'denied' ? 'bloqueado' : 'por-activar';
  const registro = await navigator.serviceWorker.ready;
  const token = await getToken(getMessaging(app), { vapidKey: CLAVE_VAPID, serviceWorkerRegistration: registro });
  if (!token) return 'por-activar';
  await setDoc(doc(db, `usuarios/${uid}/dispositivos/${await idDeDispositivo(token)}`), { token, plataforma: 'web', actualizadoEn: serverTimestamp() });
  return 'activados';
}

/** Cada vez que se abre la app con los avisos ya permitidos, se renueva el token guardado. */
export async function renovarAvisos(uid: string): Promise<void> {
  if ((await estadoDeAvisos()) === 'activados') await activarAvisos(uid);
}
