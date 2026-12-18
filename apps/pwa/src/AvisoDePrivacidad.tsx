import { TEXTO_DE_PRIVACIDAD, TITULO_DE_PRIVACIDAD } from './privacidad.js';

/** Solo informa: sin casillas ni botones de aceptar o rechazar. */
export function AvisoDePrivacidad({ abierto = false }: { abierto?: boolean }) {
  return (
    <details className="privacidad" open={abierto}>
      <summary>{TITULO_DE_PRIVACIDAD}</summary>
      {TEXTO_DE_PRIVACIDAD.map((p) => (
        <p key={p}>{p}</p>
      ))}
    </details>
  );
}
