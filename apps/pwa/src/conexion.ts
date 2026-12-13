import { useSyncExternalStore } from 'react';

function suscribir(aviso: () => void): () => void {
  addEventListener('online', aviso);
  addEventListener('offline', aviso);
  return () => {
    removeEventListener('online', aviso);
    removeEventListener('offline', aviso);
  };
}

/** `false` cuando el navegador dice que no hay red (PR 8.4). */
export const useEnLinea = (): boolean => useSyncExternalStore(suscribir, () => navigator.onLine, () => true);
export const enLinea = (): boolean => navigator.onLine;
