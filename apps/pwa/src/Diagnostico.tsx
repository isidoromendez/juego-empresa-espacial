import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { Administracion } from './Administracion.js';
import { ejecutar } from './api.js';
import { tiemposDeArranque } from './arranque.js';
import { type UsoDelDia, resumir, textoDeCosto, usoDeDocumento } from './costoIA.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';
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

/** Cuánto tardó cada paso del arranque (para entender una primera carga lenta). */
function TiemposDeArranque() {
  const t = tiemposDeArranque();
  if (t.length === 0) return null;
  return (
    <section className="bloque" aria-label="Arranque">
      <h3 className="subtitulo">Arranque de esta carga</h3>
      <ul className="lista">
        {t.map((x) => (
          <li key={x.paso}>{x.paso}: {x.ms} ms</li>
        ))}
      </ul>
    </section>
  );
}

const LETRAS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const codigoAlAzar = (): string => Array.from(crypto.getRandomValues(new Uint8Array(5)), (b) => LETRAS[b % LETRAS.length]).join('');

/** Manda un aviso push completo (título, texto e imagen) a este usuario; el código al lado del botón lo identifica. */
function ProbarPush() {
  const [codigo, setCodigo] = useState(codigoAlAzar);
  const [estado, setEstado] = useState('');
  const [enviando, setEnviando] = useState(false);
  async function mandar() {
    setEnviando(true);
    try {
      const r = await ejecutar({ tipo: 'probarPush', codigo });
      if (r.tipo !== 'push-probado') throw new Error('Respuesta inesperada');
      setEstado(r.dispositivos === 0 ? 'No hay dispositivos registrados: activá los avisos primero.' : `Mandado el aviso ${codigo} a ${r.enviados} de ${r.dispositivos} dispositivo(s).`);
      setCodigo(codigoAlAzar());
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo mandar el aviso de prueba.'));
    } finally {
      setEnviando(false);
    }
  }
  return (
    <section className="bloque" aria-label="Probar aviso push">
      <h3 className="subtitulo">Probar aviso push</h3>
      <p>
        <button type="button" className="boton" onClick={() => void mandar()} disabled={enviando}>
          {enviando ? 'Mandando…' : 'Mandarme un aviso de prueba'}
        </button>{' '}
        <code>{codigo}</code>
      </p>
      <p className="vacio">El aviso llega con título, texto, imagen y el mismo código de al lado. {estado}</p>
    </section>
  );
}

const PASOS_DEL_RELOJ: readonly { readonly texto: string; readonly minutos: number }[] = [
  { texto: '+1 hora', minutos: 60 },
  { texto: '+6 horas', minutos: 360 },
  { texto: '+1 día', minutos: 1440 },
  { texto: '+3 días', minutos: 4320 },
];

/** Solo cuentas de prueba (el servidor lo niega al resto): adelanta el reloj del mundo para probar viajes y esperas sin esperar. Se muestra con `?reloj=1`. */
function AdelantarReloj() {
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  async function adelantar(minutos: number) {
    setTrabajando(true);
    setEstado('Adelantando…');
    try {
      const r = await ejecutar({ tipo: 'adelantarReloj', minutos });
      if (r.tipo !== 'reloj-adelantado') throw new Error('Respuesta inesperada');
      setEstado(`Listo: el mundo va ${(r.desfaseMs / 3_600_000).toFixed(1)} h adelantado. Hora del mundo: ${new Date(Date.now() + r.desfaseMs).toLocaleString('es-AR')}.`);
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo adelantar el reloj (solo las cuentas de prueba pueden).'));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <section className="bloque" aria-label="Adelantar el reloj">
      <h3 className="subtitulo">Adelantar el reloj del mundo (solo pruebas)</h3>
      <p>
        {PASOS_DEL_RELOJ.map((p) => (
          <button key={p.minutos} type="button" className="boton" disabled={trabajando} onClick={() => void adelantar(p.minutos)}>
            {p.texto}
          </button>
        ))}
      </p>
      <p className="vacio">{estado}</p>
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
      <ProbarPush />
      {new URLSearchParams(location.search).get('reloj') === '1' && <AdelantarReloj />}
      {new URLSearchParams(location.search).get('admin') === '1' && <Administracion />}
      <TiemposDeArranque />
      <CostoDeIA uid={uid} />
    </>
  );
}
