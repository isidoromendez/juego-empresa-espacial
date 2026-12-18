import { useEffect, useState } from 'react';
import { LINEAS_DE_CARGA, vistaDeCarga } from './carga.js';

/** Consola de arranque: va soltando líneas de a poco; si tarda de más, avisa y ofrece reintentar. */
export function Cargando() {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => setMs(performance.now() - t0), 150);
    return () => clearInterval(id);
  }, []);
  const v = vistaDeCarga(ms);
  return (
    <div className="consola carga" aria-busy="true" role="status" aria-label="Cargando Light Delay">
      {v.lineas > 0 && (
        <div className="carga-texto">
          <span className="carga-marca">Light Delay</span>
          {LINEAS_DE_CARGA.slice(0, v.lineas).map((l, i) => (
            <p key={l}>
              <span className="carga-flecha">›</span> {l}
              {i < v.lineas - 1 || v.esperando ? <span className="carga-ok"> · listo</span> : null}
            </p>
          ))}
          {v.esperando && !v.tarda && (
            <p>
              <span className="carga-flecha">›</span> Esperando la señal
            </p>
          )}
          {v.tarda && (
            <>
              <p className="carga-demora">La señal tarda más de lo normal.</p>
              <button type="button" className="carga-reintentar" onClick={() => location.reload()}>
                Reintentar
              </button>
            </>
          )}
          {!v.tarda && <span className="carga-cursor" aria-hidden="true" />}
        </div>
      )}
    </div>
  );
}
