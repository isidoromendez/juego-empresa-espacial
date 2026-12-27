import { useEffect } from 'react';
import { ahoraDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { tocaAbrir } from './apertura.js';

/**
 * Pone el mundo al día (eventos que pasaron mientras no estabas: candidatos, pedidos, pagos) al abrir la app,
 * sea cual sea la pestaña, de nuevo cuando vuelve a primer plano y cada tanto mientras sigue abierta. Antes solo ocurría al abrir Operaciones.
 * Los errores se ignoran: sin partida o sin red se sigue mostrando lo último que se sabía.
 */
export function usePonerAlDia(): void {
  useEffect(() => {
    let ultima: number | null = null;
    const abrir = () => {
      if (!tocaAbrir(ultima, ahoraDelMundo())) return;
      ultima = ahoraDelMundo();
      void ejecutar({ tipo: 'abrirSesion' }).catch(() => undefined);
    };
    abrir();
    const alVolver = () => {
      if (document.visibilityState === 'visible') abrir();
    };
    document.addEventListener('visibilitychange', alVolver);
    // Con la app abierta se sigue poniendo al día: el mundo solo avanza cuando alguien lo lee, y si no, lo que un miembro contesta recién se vería al recargar.
    const latido = setInterval(alVolver, 10_000);
    return () => {
      document.removeEventListener('visibilitychange', alVolver);
      clearInterval(latido);
    };
  }, []);
}
