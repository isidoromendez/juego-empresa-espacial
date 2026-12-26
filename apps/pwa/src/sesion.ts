import { GoogleAuthProvider, onAuthStateChanged, signInWithEmailAndPassword, signInWithPopup, signOut, type User } from 'firebase/auth';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { auth, db } from './firebase.js';
import { marcar } from './arranque.js';
import { perfilInicial } from './perfil.js';
import { conUnReintento } from './reintento.js';

export type EstadoSesion =
  | { tipo: 'cargando' }
  | { tipo: 'sin-sesion' }
  | { tipo: 'con-sesion'; usuario: User }
  /** Hay sesión pero no se pudo preparar el perfil (falla pasajera): se avisa sin cerrar la sesión. */
  | { tipo: 'sin-perfil'; usuario: User };

/** Crea `usuarios/{uid}` la primera vez. Las reglas solo dejan crear el propio documento. */
async function asegurarPerfil(usuario: User): Promise<void> {
  const ref = doc(db, 'usuarios', usuario.uid);
  if ((await getDoc(ref)).exists()) return;
  const zona = Intl.DateTimeFormat().resolvedOptions().timeZone;
  await setDoc(ref, { ...perfilInicial(usuario, zona), creadoEn: serverTimestamp() });
}

export function useSesion(): { estado: EstadoSesion; error: string | null; reintentarPerfil: () => void } {
  const [estado, setEstado] = useState<EstadoSesion>({ tipo: 'cargando' });
  const [error, setError] = useState<string | null>(null);

  useEffect(
    () =>
      onAuthStateChanged(auth, (usuario) => {
        marcar('sesion-lista');
        if (!usuario) {
          setEstado({ tipo: 'sin-sesion' });
          return;
        }
        prepararPerfil(usuario);
      }),
    [],
  );

  /** Prepara el perfil con un reintento; si igual falla, no se cierra la sesión: se avisa y se puede reintentar. */
  function prepararPerfil(usuario: User): void {
    setError(null);
    conUnReintento(() => asegurarPerfil(usuario), 1500)
      .then(() => {
        marcar('perfil-listo');
        setEstado({ tipo: 'con-sesion', usuario });
      })
      .catch(() => setEstado({ tipo: 'sin-perfil', usuario }));
  }

  function reintentarPerfil(): void {
    if (estado.tipo !== 'sin-perfil') return;
    setEstado({ tipo: 'cargando' });
    prepararPerfil(estado.usuario);
  }

  return { estado, error, reintentarPerfil };
}

export async function entrarConGoogle(): Promise<void> {
  await signInWithPopup(auth, new GoogleAuthProvider());
}

/** Ingreso con correo y contraseña, solo para cuentas de administración creadas a mano (se muestra con #ingreso; no hay alta desde la app). */
export async function entrarConCorreo(correo: string, clave: string): Promise<void> {
  await signInWithEmailAndPassword(auth, correo.trim(), clave);
}

export function salir(): Promise<void> {
  return signOut(auth);
}
