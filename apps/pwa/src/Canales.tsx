import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { collection, doc, getDocs, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { useEffect, useRef, useState } from 'react';
import { ahoraDelMundo, useDesfaseDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { type MensajeVista, esperandoRespuesta, estadoDeMensaje, respuestaMinimaMs, segundosParaAck, textoDuracion, unirMensajes } from './canal.js';
import { db } from './firebase.js';
import { NOMBRE_DE_LUGAR, type Lugar } from './mapa.js';
import { type TrayectoriaDeNave, telemetriaDe } from '@light-delay/modelo';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

interface Canal {
  id: string;
  titulo: string;
  subtitulo: string;
  lugar: Lugar | null;
  tipo: 'persona' | 'empresa' | 'conversacion' | 'puente' | 'telemetria' | 'alertas';
  activoId: string | null;
}

const base = (uid: string) => `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/canales`;
/** Margen contra relojes del celular adelantados: las reglas comparan contra la hora del servidor. */
const MARGEN_MS = 3000;
const CADA_MS = 2000;

export function Canales({ uid }: { uid: string }) {
  const [canales, setCanales] = useState<Canal[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);

  useEffect(
    () =>
      onSnapshot(
        collection(db, base(uid)),
        (q) =>
          setCanales(
            q.docs.map((d) => ({
              id: d.id,
              titulo: String(d.get('titulo')),
              subtitulo: String(d.get('subtitulo')),
              lugar: (d.get('lugar') as Lugar | undefined) ?? null,
              tipo: (d.get('tipo') as Canal['tipo'] | undefined) ?? 'persona',
              activoId: (d.get('activoId') as string | undefined) ?? null,
            })),
          ),
        () => setCanales([]),
      ),
    [uid],
  );

  if (canales === null) return <p className="vacio">Cargando…</p>;
  if (canales.length === 0) return <p className="vacio">Sin canales abiertos todavía.</p>;
  const canal = canales.find((c) => c.id === abierto);
  if (canal?.tipo === 'telemetria' && canal.activoId) return <CanalDeTelemetria uid={uid} canal={canal} activoId={canal.activoId} volver={() => setAbierto(null)} />;
  if (canal && canal.tipo !== 'persona' && canal.tipo !== 'empresa' && canal.tipo !== 'conversacion') return <CanalDeNave canal={canal} volver={() => setAbierto(null)} />;
  if (canal) return <Conversacion uid={uid} canal={canal} volver={() => setAbierto(null)} />;

  // Los canales donde el jugador participa y las conversaciones privadas de otras personas, que por ahora puede leer sin escribir (provisorio, para ver cómo se comportan).
  const propios = canales.filter((c) => c.tipo !== 'conversacion');
  const privados = canales.filter((c) => c.tipo === 'conversacion');
  const fila = (c: Canal) => (
    <li key={c.id}>
      <button type="button" className="fila" onClick={() => setAbierto(c.id)}>
        <span>
          {c.titulo} <span className="vacio">{c.subtitulo}</span>
        </span>
        <span className="vacio">{c.lugar ? NOMBRE_DE_LUGAR[c.lugar] : ''}</span>
      </button>
    </li>
  );
  return (
    <>
      <h3 className="subtitulo">Tus canales</h3>
      <ul className="lista lista-toque">{propios.map(fila)}</ul>
      {privados.length > 0 && (
        <>
          <h3 className="subtitulo">Conversaciones privadas de otros</h3>
          <p className="vacio">No participás: las podés leer, pero no escribir.</p>
          <ul className="lista lista-toque">{privados.map(fila)}</ul>
        </>
      )}
    </>
  );
}

/** Qué canal abrir desde otra pantalla: el de una persona o el de todo el equipo. */
export type DestinoDeCanal = { readonly personaId: string } | { readonly equipo: true };

const esElDestino = (c: Canal & { personaId: string | null }, d: DestinoDeCanal) => ('equipo' in d ? c.tipo === 'empresa' : c.tipo === 'persona' && c.personaId === d.personaId);

/** Abre directo la conversación con una persona o con todo el equipo (se entra desde la pestaña Equipo). */
export function CanalAbierto({ uid, destino, volver }: { uid: string; destino: DestinoDeCanal; volver: () => void }) {
  const [canal, setCanal] = useState<Canal | null | undefined>(undefined);
  const clave = 'equipo' in destino ? 'equipo' : destino.personaId;
  useEffect(
    () =>
      onSnapshot(
        collection(db, base(uid)),
        (q) => {
          const hallado = q.docs
            .map((d) => ({
              id: d.id,
              titulo: String(d.get('titulo')),
              subtitulo: String(d.get('subtitulo')),
              lugar: (d.get('lugar') as Lugar | undefined) ?? null,
              tipo: (d.get('tipo') as Canal['tipo'] | undefined) ?? 'persona',
              activoId: (d.get('activoId') as string | undefined) ?? null,
              personaId: (d.get('personaId') as string | undefined) ?? null,
            }))
            .find((c) => esElDestino(c, 'equipo' === clave ? { equipo: true } : { personaId: clave }));
          setCanal(hallado ?? null);
        },
        () => setCanal(null),
      ),
    [uid, clave],
  );
  if (canal === undefined) return <p className="vacio">Cargando…</p>;
  if (canal === null) {
    return (
      <>
        <button type="button" className="boton" onClick={volver}>Volver</button>
        <p className="vacio">Todavía no hay un canal abierto con esta persona.</p>
      </>
    );
  }
  return <Conversacion uid={uid} canal={canal} volver={volver} />;
}

const hora = (ms: number) => new Date(ms).toLocaleTimeString('es-AR', { hour12: false });

function Conversacion({ uid, canal, volver }: { uid: string; canal: Canal; volver: () => void }) {
  const [mensajes, setMensajes] = useState<MensajeVista[]>([]);
  const [ahora, setAhora] = useState(ahoraDelMundo());
  const desfaseDelMundo = useDesfaseDelMundo();
  useEffect(() => setAhora(ahoraDelMundo()), [desfaseDelMundo]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ultimo = useRef(0);
  const ruta = `${base(uid)}/${canal.id}/mensajes`;

  useEffect(() => {
    let vivo = true;
    // Los mensajes que todavía no "llegaron" no se pueden leer: se pregunta cada tanto por los nuevos.
    async function buscar() {
      const hasta = ahoraDelMundo() - MARGEN_MS;
      try {
        const q = await getDocs(
          query(
            collection(db, ruta),
            where('visibleDesde', '>', Timestamp.fromMillis(ultimo.current)),
            where('visibleDesde', '<=', Timestamp.fromMillis(hasta)),
            orderBy('visibleDesde'),
          ),
        );
        if (!vivo || q.empty) return;
        const nuevos = q.docs.map((d) => ({
          id: d.id,
          de: d.get('de') as 'jugador' | 'persona',
          ...(d.get('deNombre') ? { nombre: String(d.get('deNombre')) } : {}),
          texto: String(d.get('texto')),
          txMs: Number(d.get('txMs')),
          rxMs: Number(d.get('rxMs')),
          ackMs: Number(d.get('ackMs')),
          demoraMs: Number(d.get('demoraMs')),
          visibleDesdeMs: (d.get('visibleDesde') as Timestamp).toMillis(),
        }));
        ultimo.current = Math.max(...nuevos.map((m) => m.visibleDesdeMs));
        setMensajes((actuales) => unirMensajes(actuales, nuevos));
      } catch {
        // Sin conexión o sin permiso: se vuelve a intentar en el próximo ciclo.
      }
    }
    void buscar();
    const buscador = setInterval(() => void buscar(), CADA_MS);
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 500);
    return () => {
      vivo = false;
      clearInterval(buscador);
      clearInterval(reloj);
    };
  }, [ruta]);

  async function enviar() {
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    setError(null);
    try {
      const r = await ejecutar({ tipo: 'enviarMensaje', canalId: canal.id, texto: t });
      if (r.tipo === 'mensaje-enviado') {
        // El propio mensaje se muestra enseguida, sin esperar a la próxima consulta.
        const propio: MensajeVista = { id: r.mensajeId, de: 'jugador', texto: t, txMs: r.txMs, rxMs: r.rxMs, ackMs: r.ackMs, demoraMs: r.demoraMs, visibleDesdeMs: r.txMs };
        setMensajes((actuales) => unirMensajes(actuales, [propio]));
      }
      setTexto('');
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No pudimos enviar el mensaje.'));
    } finally {
      setEnviando(false);
    }
  }

  const resp = respuestaMinimaMs(mensajes);
  return (
    <>
      <button type="button" className="boton" onClick={volver}>
        Volver
      </button>
      <h2 className="subtitulo" style={{ marginTop: 16 }}>{canal.titulo}</h2>
      <p className="vacio">
        {canal.subtitulo}
        {canal.lugar ? ` · ${NOMBRE_DE_LUGAR[canal.lugar]}` : ''}
        {resp !== null && ` · RESP. MÍN. ${textoDuracion(resp)}`}
      </p>

      <ul className="lista mensajes">
        {mensajes.map((m) => {
          const estado = estadoDeMensaje(m, ahora);
          return (
            <li key={m.id} className={m.de === 'jugador' ? 'mio' : 'suyo'}>
              <span className="vacio">
                {estado} {hora(m.de === 'jugador' ? m.txMs : m.rxMs)}
                {estado === 'TX' && ` · confirmación en ${segundosParaAck(m, ahora)} s`}
              </span>
              <span>{m.nombre ? `${m.nombre}: ${m.texto}` : m.texto}</span>
            </li>
          );
        })}
      </ul>
      {esperandoRespuesta(mensajes) && <p className="alerta">ESPERANDO…</p>}

      {canal.tipo === 'conversacion' ? (
        <p className="vacio">Conversación de tu equipo con otra organización: la podés leer, pero no escribir.</p>
      ) : (
      <form
        onSubmit={(ev) => {
          ev.preventDefault();
          void enviar();
        }}
      >
        <textarea className="nota-texto" value={texto} maxLength={1000} rows={2} placeholder="Escribir…" onChange={(e) => setTexto(e.target.value)} />
        <button type="submit" className="boton" disabled={!texto.trim() || enviando}>
          {enviando ? 'Enviando…' : 'Enviar'}
        </button>
        {error && <p className="error">{error}</p>}
      </form>
      )}
    </>
  );
}

function CanalDeNave({ canal, volver }: { canal: Canal; volver: () => void }) {
  return (
    <>
      <button type="button" className="boton" onClick={volver}>
        Volver
      </button>
      <h2 className="subtitulo" style={{ marginTop: 16 }}>{canal.titulo}</h2>
      <p className="vacio">{canal.subtitulo}</p>
      <p className="vacio" style={{ marginTop: 12 }}>
        {canal.tipo === 'alertas' ? 'Sin alertas.' : 'Sin novedades del puente.'}
      </p>
    </>
  );
}

/** Telemetría "en vivo": se calcula en el celular a partir de la trayectoria y la hora; no se guarda nada por segundo. */
function CanalDeTelemetria({ uid, canal, activoId, volver }: { uid: string; canal: Canal; activoId: string; volver: () => void }) {
  const [nave, setNave] = useState<{ matricula: string; lugar: Lugar; trayectoria: TrayectoriaDeNave | null } | null>(null);
  const [ahora, setAhora] = useState(ahoraDelMundo());
  const desfaseDelMundo = useDesfaseDelMundo();
  useEffect(() => setAhora(ahoraDelMundo()), [desfaseDelMundo]);

  useEffect(() => {
    const baja = onSnapshot(doc(db, `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/activos/${activoId}`), (d) =>
      setNave(d.exists() ? { matricula: String(d.get('matricula')), lugar: d.get('lugar') as Lugar, trayectoria: (d.get('trayectoria') as TrayectoriaDeNave | null) ?? null } : null),
    );
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 1000);
    return () => {
      baja();
      clearInterval(reloj);
    };
  }, [uid, activoId]);

  // La señal viaja: lo que se ve es lo que pasaba hace Δt.
  const t = nave ? telemetriaDe(nave.matricula, nave.lugar, nave.trayectoria, ahora - telemetriaDe(nave.matricula, nave.lugar, nave.trayectoria, ahora).demoraMs) : null;
  const fmt = (n: number, d = 0) => n.toLocaleString('es-AR', { maximumFractionDigits: d });
  return (
    <>
      <button type="button" className="boton" onClick={volver}>
        Volver
      </button>
      <h2 className="subtitulo" style={{ marginTop: 16 }}>{canal.titulo}</h2>
      <p className="vacio">{canal.subtitulo}</p>
      {t ? (
        <dl className="datos" style={{ marginTop: 12 }}>
          <dt>Δt</dt>
          <dd>−{textoDuracion(t.demoraMs)}</dd>
          <dt>Distancia a la Tierra</dt>
          <dd>{fmt(t.distanciaTierraKm)} km</dd>
          <dt>Velocidad</dt>
          <dd>{fmt(t.velocidadKmS, 2)} km/s</dd>
          <dt>Combustible</dt>
          <dd>{fmt(t.combustiblePct, 1)} %</dd>
          <dt>Temp. casco</dt>
          <dd>{t.temperaturaCasco} °C</dd>
          <dt>Temp. motor</dt>
          <dd>{t.temperaturaMotor} °C</dd>
        </dl>
      ) : (
        <p className="vacio">Sin datos de la nave.</p>
      )}
      <p className="vacio" style={{ marginTop: 12 }}>Lo que ves es lo que pasaba hace Δt: la señal tarda en llegar.</p>
    </>
  );
}
