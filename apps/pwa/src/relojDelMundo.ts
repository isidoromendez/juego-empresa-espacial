import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect } from 'react';
import { db } from './firebase.js';

/**
 * La hora del mundo: la real, más el desfase de las cuentas de prueba con el reloj adelantado
 * (`usuarios/{uid}/prueba/reloj`, que escribe solo el servidor). Para todos los demás el desfase es 0.
 */
let desfaseMs = 0;

export const ahoraDelMundo = (): number => Date.now() + desfaseMs;

export const fijarDesfaseDelMundo = (ms: number): void => {
  desfaseMs = Number.isFinite(ms) && ms > 0 ? Math.trunc(ms) : 0;
};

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
