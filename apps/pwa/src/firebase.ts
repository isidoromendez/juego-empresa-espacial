import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { getAuth } from 'firebase/auth';
import { initializeFirestore, persistentLocalCache, persistentMultipleTabManager } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions';

/** Configuración pública de la app web de Firebase. No es un secreto: la seguridad
 *  la dan Authentication, App Check y las reglas de Firestore (firestore.rules). */
export const app = initializeApp({
  apiKey: 'AIzaSyBXdxJysRK4ft_BV30Y_X-_IM73QYd1T8U',
  authDomain: 'light-delay.firebaseapp.com',
  projectId: 'light-delay',
  storageBucket: 'light-delay.firebasestorage.app',
  messagingSenderId: '562742731162',
  appId: '1:562742731162:web:a21223872da8156193da23',
});

/** Clave pública de reCAPTCHA Enterprise para App Check. Vacía hasta crearla en la consola
 *  (pendiente del PR 0.5); mientras esté vacía, la PWA no manda token y `comando` la rechaza. */
const CLAVE_RECAPTCHA = '6LcRNUYuAAAAAJUeTGiKBXr9p2K5QuOWURbGdHo4';

/** Clave pública de Web Push (la de "Certificados push web" en Cloud Messaging, en la consola de Firebase).
 *  No es un secreto. Mientras esté vacía, la PWA no ofrece activar los avisos. */
export const CLAVE_VAPID = 'BGHYiWdO15ZISwuZ-gKV7inZPUtrnTvretpivICwtc9zdcTE-SDv1aRaR1I8baY7asxDY_B2uluAJTwx7Fw6FB8';

/** Contra los emuladores (`npm run emuladores`) se trabaja con `VITE_EMULADORES=true`. */
const usaEmuladores = import.meta.env.VITE_EMULADORES === 'true';

if (usaEmuladores) {
  // Token de depuración de App Check para desarrollo local.
  (self as unknown as { FIREBASE_APPCHECK_DEBUG_TOKEN?: boolean }).FIREBASE_APPCHECK_DEBUG_TOKEN = true;
}
if (CLAVE_RECAPTCHA || usaEmuladores) {
  initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(CLAVE_RECAPTCHA), isTokenAutoRefreshEnabled: true });
}

export const auth = getAuth(app);
/** Con caché local en el dispositivo: sin conexión se sigue viendo lo último que se leyó (PR 8.4). */
export const db = initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) });
export const functions = getFunctions(app, 'us-central1');
if (usaEmuladores) connectFunctionsEmulator(functions, '127.0.0.1', 5001);
