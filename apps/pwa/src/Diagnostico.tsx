import { useState } from 'react';
import { ejecutar } from './api.js';

/** Pantalla de prueba de conexión con el servidor. Se abre con `#diagnostico` en la dirección. */
export function Diagnostico() {
  const [salida, setSalida] = useState<string>('Sin probar.');
  const [probando, setProbando] = useState(false);

  async function probar() {
    setProbando(true);
    try {
      setSalida(JSON.stringify(await ejecutar({ tipo: 'ping' }), null, 2));
    } catch (e) {
      const { code, message } = e as { code?: string; message?: string };
      setSalida(`Error${code ? ` (${code})` : ''}: ${message ?? 'desconocido'}`);
    } finally {
      setProbando(false);
    }
  }

  return (
    <>
      <h1 className="titulo">Diagnóstico</h1>
      <button type="button" className="boton" onClick={() => void probar()} disabled={probando}>
        {probando ? 'Probando…' : 'Probar comando'}
      </button>
      <pre className="diagnostico">{salida}</pre>
    </>
  );
}
