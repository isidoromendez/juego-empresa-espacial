import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

/** Configuración pública de la app web de Firebase. No es un secreto: la seguridad
 *  la dan Authentication y las reglas de Firestore (firestore.rules). */
const app = initializeApp({
  apiKey: 'AIzaSyBXdxJysRK4ft_BV30Y_X-_IM73QYd1T8U',
  authDomain: 'light-delay.firebaseapp.com',
  projectId: 'light-delay',
  storageBucket: 'light-delay.firebasestorage.app',
  messagingSenderId: '562742731162',
  appId: '1:562742731162:web:a21223872da8156193da23',
});

export const auth = getAuth(app);
export const db = getFirestore(app);
