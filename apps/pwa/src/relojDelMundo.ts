import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useSyncExternalStore } from 'react';
import { db } from './firebase.js';

/**
 * La hora del mundo: la real, más el desfase de las cuentas de prueba con el reloj adelantado
 * (`usuarios/{uid}/prueba/reloj`, que escribe solo el servidor). Para todos los demás el desfase es 0.
 */
let desfaseMs = 0;

export const ahoraDelMundo = (): number => Date.now() + desfaseMs;

const oyentes = new Set<() => void>();

export const fijarDesfaseDelMundo = (ms: number): void => {
  const nuevo = Number.isFinite(ms) && ms > 0 ? Math.trunc(ms) : 0;
  if (nuevo === desfaseMs) return;
  desfaseMs = nuevo;
  for (const o of oyentes) o();
};

/** El desfase actual, para que las pantallas con reloj propio se actualicen apenas cambia. */
export function useDesfaseDelMundo(): number {
  return useSyncExternalStore(
    (avisar) => {
      oyentes.add(avisar);
      return () => oyentes.delete(avisar);
    },
    () => desfaseMs,
  );
}

/** Mantiene el desfase al día mientras la app está abierta. Sin documento (la gran mayoría) o sin permiso, es 0. */
export function useRelojDelMundo(uid: string): void {
  useEffect(
    () =>
      onSnapshot(
        doc(db, `usuarios/${uid}/prueba/reloj`),
        (d) => fijarDesfaseDelMundo(d.exists() ? Number(d.get('desfaseMs')) : 0),
        () => fijarDesfaseDelMundo(0),
      ),
    [uid],
  );
}
