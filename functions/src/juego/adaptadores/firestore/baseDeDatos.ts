import { type App, getApp, getApps, initializeApp } from 'firebase-admin/app';
import { type Firestore, getFirestore } from 'firebase-admin/firestore';

const NOMBRE_POR_DEFECTO = '[DEFAULT]';

/**
 * Firestore de la app por defecto. Mirar solo si hay alguna app no alcanza: otras librerías pueden
 * haber creado apps con nombre propio y entonces la por defecto nunca se inicializaba (error 500 en `comando`).
 */
export function baseDeDatos(): Firestore {
  const app: App = getApps().some((a) => a.name === NOMBRE_POR_DEFECTO) ? getApp() : initializeApp();
  return getFirestore(app);
}
