import { createContext, useContext, useEffect } from 'react';

/** Una charla abierta ocupa toda la pantalla (sin el título de la pestaña): la consola lo sabe por acá. */
export const PlenoContext = createContext<(pleno: boolean) => void>(() => undefined);

export function usePantallaCompleta(): void {
  const poner = useContext(PlenoContext);
  useEffect(() => {
    poner(true);
    return () => poner(false);
  }, [poner]);
}
