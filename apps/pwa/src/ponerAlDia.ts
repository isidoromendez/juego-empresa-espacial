import { useEffect } from 'react';
import { clearIndexedDbPersistence, terminate } from 'firebase/firestore';
import { db } from './firebase.js';
import { ahoraDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { tocaAbrir } from './apertura.js';

/** Si el servidor dice que ya no hay mundo (lo borró el administrador), lo que quedó guardado en este dispositivo es un residuo: se limpia y se recarga una vez. */
function olvidarSiNoHayMundo(e: unknown): void {
  const codigo = (e as { details?: { codigo?: string } } | undefined)?.details?.codigo;
  if (codigo !== 'sin-partida') return;
  try {
    if (sessionStorage.getItem('cacheLimpiada') === '1') return;
    sessionStorage.setItem('cacheLimpiada', '1');
  } catch {
    return;
  }
  void terminate(db)
    .then(() => clearIndexedDbPersistence(db))
    .catch(() => undefined)
    .finally(() => location.reload());
}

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
      void ejecutar({ tipo: 'abrirSesion' })
        .then(() => {
          try {
            sessionStorage.removeItem('cacheLimpiada');
          } catch {
            /* sin almacenamiento de sesión */
          }
        })
        .catch(olvidarSiNoHayMundo);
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
