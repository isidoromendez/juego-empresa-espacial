import { useCallback, useEffect, useRef, useState } from 'react';
import { registerSW } from 'virtual:pwa-register';

const CADA_CUANTO_MIRAR_MS = 30 * 60_000;

/**
 * Detecta que hay una versión nueva de la app (el service worker nuevo queda esperando). `recargar` la activa y recarga la
 * página. Además mira si hay una nueva cada tanto y cada vez que la app vuelve a verse, para no depender de que la cierren.
 */
export function useVersionNueva(): { readonly hayNueva: boolean; readonly recargar: () => void } {
  const [hayNueva, setHayNueva] = useState(false);
  const actualizar = useRef<(recargar?: boolean) => Promise<void>>(async () => undefined);
  useEffect(() => {
    let registro: ServiceWorkerRegistration | undefined;
    actualizar.current = registerSW({
      onNeedRefresh: () => setHayNueva(true),
      onRegisteredSW: (_url, r) => {
        registro = r;
      },
    });
    const mirar = () => void registro?.update().catch(() => undefined);
    const reloj = setInterval(mirar, CADA_CUANTO_MIRAR_MS);
    const alVolver = () => {
      if (document.visibilityState === 'visible') mirar();
    };
    document.addEventListener('visibilitychange', alVolver);
    return () => {
      clearInterval(reloj);
      document.removeEventListener('visibilitychange', alVolver);
    };
  }, []);
  const recargar = useCallback(() => void actualizar.current(true), []);
  return { hayNueva, recargar };
}
