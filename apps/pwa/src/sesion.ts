import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from './firebase.js';
import { perfilInicial } from './perfil.js';

export type EstadoSesion =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'con-sesion'; usuario: User };

/** Crea `usuarios/{uid}` la primera vez. Las reglas solo dejan crear el propio documento. */
async function asegurarPerfil(usuario: User): Promise<void> {
  const ref = doc(db, 'usuarios', usuario.uid);
  if ((await getDoc(ref)).exists()) return;
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await setDoc(ref, { ...perfilInicial(usuario, zona), creadoEn: serverTimestamp() });
}

export function useSesion(): { estado: EstadoSesion; error: string | null } {
  const [estado, setEstado] = useState<EstadoSesion>({ tipo: 'cargando' });
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (usuario) => {
        if (!usuario) {
          setEstado({ tipo: 'sin-sesion' });
          return;
        }
        asegurarPerfil(usuario)
          .then(() => setEstado({ tipo: 'con-sesion', usuario }))
          .catch(() => {
            setError('No pudimos preparar tu cuenta. Probá de nuevo en un rato.');
            void signOut(auth);
          });
      }),
    [],
  );

  return { estado, error };
}

export async function entrarConGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider());
}

/** Ingreso con correo y contraseña, solo para la cuenta de prueba (se muestra con #prueba; no hay alta desde la app). */
export async function entrarConCorreo(correo: string, clave: string): Promise<void> {
  await signInWithEmailAndPassword(auth, correo.trim(), clave);
}

export function salir(): Promise<void> {
  return signOut(auth);
}
