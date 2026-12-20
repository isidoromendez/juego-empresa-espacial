import { useEffect } from 'react';
import { ahoraDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { tocaAbrir } from './apertura.js';

/**
 * Pone el mundo al día (eventos que pasaron mientras no estabas: candidatos, pedidos, pagos) al abrir la app,
 * sea cual sea la pestaña, y de nuevo cuando vuelve a primer plano. Antes solo ocurría al abrir Operaciones.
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
    return () => document.removeEventListener('visibilitychange', alVolver);
  }, []);
}
