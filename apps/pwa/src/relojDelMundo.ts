import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useSyncExternalStore } from 'react';
import { db } from './firebase.js';

/**
 * La hora del mundo: la real, más el desfase de los administradores con el reloj adelantado
 * (`usuarios/{uid}/admin/reloj`, que escribe solo el servidor), menos el tiempo que la plataforma estuvo detenida
 * (`plataforma/estado`, también solo del servidor). Mientras está detenida la hora del mundo no corre.
 */
let desfaseMs = 0;
export interface EstadoDePlataformaVisible {
  readonly estado: 'activa' | 'detenida';
  readonly pausaAcumuladaMs: number;
  readonly detenidaEnMs?: number;
}
let plataforma: EstadoDePlataformaVisible = { estado: 'activa', pausaAcumuladaMs: 0 };
/** Cambia con cualquier ajuste del reloj, para que las pantallas con reloj propio se actualicen. */
let version = 0;

export const ahoraDelMundo = (): number => {
  const real = plataforma.estado === 'detenida' && plataforma.detenidaEnMs !== undefined ? plataforma.detenidaEnMs : Date.now();
  return real + desfaseMs - plataforma.pausaAcumuladaMs;
};

const oyentes = new Set<() => void>();
const avisar = (): void => {
  version++;
  for (const o of oyentes) o();
};

export const fijarDesfaseDelMundo = (ms: number): void => {
  const nuevo = Number.isFinite(ms) && ms > 0 ? Math.trunc(ms) : 0;
  if (nuevo === desfaseMs) return;
  desfaseMs = nuevo;
  avisar();
};

/** Lo que dice `plataforma/estado`. Un valor raro cuenta como "activa, sin pausa" (la hora real). */
export const fijarPlataforma = (e: { estado?: unknown; pausaAcumuladaMs?: unknown; detenidaEnMs?: unknown } | null): void => {
  const pausa = typeof e?.pausaAcumuladaMs === 'number' && Number.isFinite(e.pausaAcumuladaMs) && e.pausaAcumuladaMs > 0 ? Math.trunc(e.pausaAcumuladaMs) : 0;
  const detenida = e?.estado === 'detenida';
  const nuevo: EstadoDePlataformaVisible = { estado: detenida ? 'detenida' : 'activa', pausaAcumuladaMs: pausa, ...(detenida && typeof e?.detenidaEnMs === 'number' ? { detenidaEnMs: e.detenidaEnMs } : {}) };
  if (nuevo.estado === plataforma.estado && nuevo.pausaAcumuladaMs === plataforma.pausaAcumuladaMs && nuevo.detenidaEnMs === plataforma.detenidaEnMs) return;
  plataforma = nuevo;
  avisar();
};

const suscribir = (cb: () => void) => {
  oyentes.add(cb);
  return () => oyentes.delete(cb);
};

/** Un número que cambia cuando cambia el reloj del mundo (desfase de administrador o pausa de la plataforma), para que las pantallas con reloj propio se actualicen apenas cambia. */
export function useDesfaseDelMundo(): number {
  return useSyncExternalStore(suscribir, () => version);
}

/** Si la plataforma está detenida (para mostrar el cartel de pausa). */
export function usePlataformaDetenida(): boolean {
  return useSyncExternalStore(suscribir, () => plataforma.estado === 'detenida');
}

/** Mantiene el desfase al día mientras la app está abierta. Sin documento (la gran mayoría) o sin permiso, es 0. */
export function useRelojDelMundo(uid: string): void {
  useEffect(
    () =>
      onSnapshot(
        doc(db, `usuarios/${uid}/admin/reloj`),
        (d) => fijarDesfaseDelMundo(d.exists() ? Number(d.get('desfaseMs')) : 0),
        () => fijarDesfaseDelMundo(0),
      ),
    [uid],
  );
  useEffect(
    () =>
      onSnapshot(
        doc(db, 'plataforma/estado'),
        (d) => fijarPlataforma(d.exists() ? d.data() : null),
        () => fijarPlataforma(null),
      ),
    [uid],
  );
}
