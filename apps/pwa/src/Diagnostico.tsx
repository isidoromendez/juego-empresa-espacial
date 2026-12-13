import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ejecutar } from './api.js';
import { type UsoDelDia, resumir, textoDeCosto, usoDeDocumento } from './costoIA.js';
import { db } from './firebase.js';

/** Pantalla de prueba de conexión con el servidor. Se abre con `#diagnostico` en la dirección. */
/** Gasto de IA de los últimos 7 días (cada persona ve el suyo). El cupo diario es de 100 llamadas. */
function CostoDeIA({ uid }: { uid: string }) {
  const [dias, setDias] = useState<UsoDelDia[] | null>(null);
  const [falla, setFalla] = useState<string | null>(null);
  useEffect(
    () =>
      onSnapshot(
        query(collection(db, `usuarios/${uid}/usoIA`), limit(400)),
        (q) => {
          setFalla(null);
          // Sin orden en la consulta (pedir el id descendente exige un índice): se ordena acá y se quedan los 7 días más nuevos.
          setDias(q.docs.map((d) => usoDeDocumento(d.id, d.data())).sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, 7));
        },
        (e) => {
          setFalla(e.code);
          setDias([]);
        },
      ),
    [uid],
  );
  if (!dias) return null;
  const r = resumir(dias);
  return (
    <section className="bloque" aria-label="Costo de IA">
      <h3 className="subtitulo">Costo de IA (últimos 7 días con uso)</h3>
      {falla ? <p className="vacio">No se pudo leer el uso de IA ({falla}).</p> : dias.length === 0 ? <p className="vacio">Todavía no hay uso de IA registrado.</p> : (
        <>
          <p className="vacio">{r.llamadas} llamadas, {r.tokens.toLocaleString('es-AR')} tokens, {textoDeCosto(r.costo)} estimados, {r.msPorLlamada} ms por llamada.</p>
          <ul className="lista">
            {dias.map((d) => (
              <li key={d.dia}>{d.dia}: {d.llamadas}/100 llamadas, {(d.tokensEntrada + d.tokensSalida).toLocaleString('es-AR')} tokens</li>
            ))}
          </ul>
        </>
      )}
      <p className="vacio">El precio es una estimación de la tarifa del modelo; la cuenta real está en la facturación de Google Cloud.</p>
    </section>
  );
}

export function Diagnostico({ uid }: { uid: string }) {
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
      <CostoDeIA uid={uid} />
    </>
  );
}
