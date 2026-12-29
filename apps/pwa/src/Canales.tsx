import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { type DocumentData, collection, doc, getDocs, limit, onSnapshot, orderBy, query, Timestamp, where } from 'firebase/firestore';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ahoraDelMundo, useDesfaseDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import {
  type Integrante,
  MAXIMO_EN_VENTANA,
  type MensajeVista,
  TAMANO_DE_PAGINA,
  type UltimoMensaje,
  esperandoRespuesta,
  estadoDeMensaje,
  haySinLeer,
  horaDeLista,
  iniciales,
  ordenarFilas,
  recortarVentana,
  respuestaMinimaMs,
  segundosParaAck,
  textoDeIntegrantes,
  textoDuracion,
  unirMensajes,
  vistaPrevia,
} from './canal.js';
import { db } from './firebase.js';
import { leidoHasta, marcarLeido } from './leido.js';
import { NOMBRE_DE_LUGAR, type Lugar } from './mapa.js';
import { usePantallaCompleta } from './pleno.js';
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
  personaId: string | null;
  miembros: Integrante[];
}

const base = (uid: string) => `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/canales`;
/** Margen contra relojes del celular adelantados: las reglas comparan contra la hora del servidor. */
const MARGEN_MS = 3000;
const CADA_MS = 2000;
/** Cada cuánto se mira el último mensaje de cada canal para la lista. */
const CADA_LISTA_MS = 15_000;

/** En la charla participás vos; las conversaciones entre otras personas las ves como observador. */
const participaEn = (c: Canal): boolean => c.tipo !== 'conversacion';
const tieneMensajes = (c: Canal): boolean => c.tipo === 'persona' || c.tipo === 'empresa' || c.tipo === 'conversacion';

function leerCanal(id: string, d: DocumentData): Canal {
  const miembros = Array.isArray(d['miembros']) ? (d['miembros'] as { nombre?: unknown; puesto?: unknown }[]).map((m) => ({ nombre: String(m.nombre ?? ''), puesto: String(m.puesto ?? '') })).filter((m) => m.nombre) : [];
  return {
    id,
    titulo: String(d['titulo']),
    subtitulo: String(d['subtitulo']),
    lugar: (d['lugar'] as Lugar | undefined) ?? null,
    tipo: (d['tipo'] as Canal['tipo'] | undefined) ?? 'persona',
    activoId: (d['activoId'] as string | undefined) ?? null,
    personaId: (d['personaId'] as string | undefined) ?? null,
    miembros,
  };
}

function leerMensaje(d: { id: string; get(campo: string): unknown }): MensajeVista {
  return {
    id: d.id,
    de: d.get('de') as 'jugador' | 'persona',
    ...(d.get('deNombre') ? { nombre: String(d.get('deNombre')) } : {}),
    texto: String(d.get('texto')),
    txMs: Number(d.get('txMs')),
    rxMs: Number(d.get('rxMs')),
    ackMs: Number(d.get('ackMs')),
    demoraMs: Number(d.get('demoraMs')),
    visibleDesdeMs: (d.get('visibleDesde') as Timestamp).toMillis(),
  };
}

/** El último mensaje ya llegado de cada canal con charla, para la lista (se pregunta cada tanto: los que no llegaron no se pueden leer). */
function useUltimos(uid: string, canales: readonly Canal[], recargar: number): Readonly<Record<string, UltimoMensaje | null>> {
  const [ultimos, setUltimos] = useState<Record<string, UltimoMensaje | null>>({});
  const ids = canales.filter(tieneMensajes).map((c) => c.id).join('|');
  useEffect(() => {
    let vivo = true;
    async function refrescar() {
      const hasta = Timestamp.fromMillis(ahoraDelMundo() - MARGEN_MS);
      const pares = await Promise.all(
        ids.split('|').filter(Boolean).map(async (id) => {
          try {
            const q = await getDocs(query(collection(db, `${base(uid)}/${id}/mensajes`), where('visibleDesde', '<=', hasta), orderBy('visibleDesde', 'desc'), limit(1)));
            const m = q.docs[0];
            const u: UltimoMensaje | null = m ? { de: m.get('de') as 'jugador' | 'persona', ...(m.get('deNombre') ? { nombre: String(m.get('deNombre')) } : {}), texto: String(m.get('texto')), visibleDesdeMs: (m.get('visibleDesde') as Timestamp).toMillis() } : null;
            return [id, u] as const;
          } catch {
            return null; // sin conexión o sin permiso: se conserva lo que había
          }
        }),
      );
      if (!vivo) return;
      setUltimos((antes) => ({ ...antes, ...Object.fromEntries(pares.filter((p) => p !== null)) }));
    }
    void refrescar();
    const t = setInterval(() => void refrescar(), CADA_LISTA_MS);
    return () => {
      vivo = false;
      clearInterval(t);
    };
  }, [uid, ids, recargar]);
  return ultimos;
}

export function Canales({ uid }: { uid: string }) {
  const [canales, setCanales] = useState<Canal[] | null>(null);
  const [abierto, setAbierto] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0); // al volver de una charla se refresca la lista (lo leído, lo último)
  const ultimos = useUltimos(uid, canales ?? [], vuelta);

  useEffect(() => onSnapshot(collection(db, base(uid)), (q) => setCanales(q.docs.map((d) => leerCanal(d.id, d.data()))), () => setCanales([])), [uid]);

  const cerrar = useCallback(() => {
    setAbierto(null);
    setVuelta((v) => v + 1);
  }, []);

  if (canales === null) return <p className="vacio">Cargando…</p>;
  if (canales.length === 0) return <p className="vacio">Sin canales abiertos todavía.</p>;
  const canal = canales.find((c) => c.id === abierto);
  if (canal?.tipo === 'telemetria' && canal.activoId) return <CanalDeTelemetria uid={uid} canal={canal} activoId={canal.activoId} volver={cerrar} />;
  if (canal && !tieneMensajes(canal)) return <CanalDeNave canal={canal} volver={cerrar} />;
  if (canal) return <Conversacion uid={uid} canal={canal} volver={cerrar} />;

  const ahora = ahoraDelMundo();
  const filas = canales.map((c) => {
    const ultimo = ultimos[c.id] ?? null;
    return { canal: c, titulo: c.titulo, ultimo, sinLeer: haySinLeer(ultimo, leidoHasta(uid, c.id)) };
  });
  const conversaciones = ordenarFilas(filas.filter((f) => participaEn(f.canal) && tieneMensajes(f.canal)));
  const naves = filas.filter((f) => !tieneMensajes(f.canal));
  const delEquipo = ordenarFilas(filas.filter((f) => !participaEn(f.canal)));

  const fila = (f: (typeof filas)[number]) => {
    const c = f.canal;
    const participa = participaEn(c);
    return (
      <li key={c.id}>
        <button type="button" className={participa ? 'canal-fila' : 'canal-fila observando'} onClick={() => setAbierto(c.id)}>
          <span className="avatar" aria-hidden="true">{iniciales(c.titulo)}</span>
          <span className="canal-cuerpo">
            <span className="canal-linea">
              <span className={f.sinLeer ? 'canal-titulo sin-leer' : 'canal-titulo'}>{c.titulo}</span>
              {f.ultimo && <span className="canal-hora">{horaDeLista(f.ultimo.visibleDesdeMs, ahora)}</span>}
            </span>
            {tieneMensajes(c) ? (
              <span className="canal-linea">
                <span className="canal-previa">{vistaPrevia(f.ultimo)}</span>
                {f.sinLeer && <span className="canal-punto" role="img" aria-label="Sin leer" />}
              </span>
            ) : (
              <span className="canal-linea"><span className="canal-previa">{c.subtitulo}{c.lugar ? ` · ${NOMBRE_DE_LUGAR[c.lugar]}` : ''}</span></span>
            )}
            <span className="canal-linea">
              <span className="canal-integrantes">{c.miembros.length ? textoDeIntegrantes(c.miembros, participa) : c.subtitulo}</span>
              {tieneMensajes(c) && <span className={participa ? 'pastilla participa' : 'pastilla'}>{participa ? 'Participás' : 'Solo lectura'}</span>}
            </span>
          </span>
        </button>
      </li>
    );
  };

  return (
    <>
      <section className="seccion" aria-label="Tus conversaciones">
        <h2 className="seccion-titulo">Tus conversaciones</h2>
        {conversaciones.length === 0 ? <p className="vacio">Todavía no hay conversaciones.</p> : <ul className="canal-lista">{conversaciones.map(fila)}</ul>}
      </section>
      {delEquipo.length > 0 && (
        <section className="seccion" aria-label="Charlas de tu equipo">
          <h2 className="seccion-titulo">Charlas de tu equipo</h2>
          <p className="vacio nota-seccion">No participás: las ves como observador, sin poder escribir.</p>
          <ul className="canal-lista">{delEquipo.map(fila)}</ul>
        </section>
      )}
      {naves.length > 0 && (
        <section className="seccion" aria-label="Naves">
          <h2 className="seccion-titulo">Naves</h2>
          <ul className="canal-lista">{naves.map(fila)}</ul>
        </section>
      )}
    </>
  );
}

/** Qué canal abrir desde otra pantalla: el de una persona o el de todo el equipo. */
export type DestinoDeCanal = { readonly personaId: string } | { readonly equipo: true };

const esElDestino = (c: Canal, d: DestinoDeCanal) => ('equipo' in d ? c.tipo === 'empresa' : c.tipo === 'persona' && c.personaId === d.personaId);

/** Abre directo la conversación con una persona o con todo el equipo (se entra desde la pestaña Equipo). */
export function CanalAbierto({ uid, destino, volver }: { uid: string; destino: DestinoDeCanal; volver: () => void }) {
  const [canal, setCanal] = useState<Canal | null | undefined>(undefined);
  const clave = 'equipo' in destino ? 'equipo' : destino.personaId;
  useEffect(
    () =>
      onSnapshot(
        collection(db, base(uid)),
        (q) => {
          const hallado = q.docs.map((d) => leerCanal(d.id, d.data())).find((c) => esElDestino(c, 'equipo' === clave ? { equipo: true } : { personaId: clave }));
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
const MARGEN_AL_FINAL_PX = 140;

function Conversacion({ uid, canal, volver }: { uid: string; canal: Canal; volver: () => void }) {
  usePantallaCompleta();
  const [mensajes, setMensajes] = useState<MensajeVista[]>([]);
  const [cargando, setCargando] = useState(true);
  const [hayAnteriores, setHayAnteriores] = useState(false);
  const [cargandoAnteriores, setCargandoAnteriores] = useState(false);
  const [ahora, setAhora] = useState(ahoraDelMundo());
  const desfaseDelMundo = useDesfaseDelMundo();
  useEffect(() => setAhora(ahoraDelMundo()), [desfaseDelMundo]);
  const [texto, setTexto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ultimo = useRef(0);
  const ahoraEnMensajes = useRef<readonly MensajeVista[]>([]);
  const lista = useRef<HTMLDivElement>(null);
  const alFinal = useRef(true);
  const ajuste = useRef<{ alto: number; top: number } | null>(null);
  const ruta = `${base(uid)}/${canal.id}/mensajes`;
  const participa = participaEn(canal);

  const poner = (ms: readonly MensajeVista[]) => {
    ahoraEnMensajes.current = ms;
    setMensajes([...ms]);
  };
  const estaAlFinal = () => {
    const el = lista.current;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < MARGEN_AL_FINAL_PX;
  };

  useEffect(() => {
    let vivo = true;
    let buscador: ReturnType<typeof setInterval> | undefined;
    // Se abre con lo último; lo anterior se pide al subir. Los mensajes que todavía no "llegaron" no se pueden leer: después se pregunta cada tanto por los nuevos.
    async function inicio() {
      try {
        const hasta = Timestamp.fromMillis(ahoraDelMundo() - MARGEN_MS);
        const q = await getDocs(query(collection(db, ruta), where('visibleDesde', '<=', hasta), orderBy('visibleDesde', 'desc'), limit(TAMANO_DE_PAGINA)));
        if (!vivo) return;
        const ms = q.docs.map(leerMensaje).reverse();
        ultimo.current = ms.length ? Math.max(...ms.map((m) => m.visibleDesdeMs)) : 0;
        alFinal.current = true;
        poner(ms);
        setHayAnteriores(q.size >= TAMANO_DE_PAGINA);
      } catch {
        // Sin conexión o sin permiso: queda vacía y se reintenta con los nuevos.
      } finally {
        if (vivo) setCargando(false);
      }
      if (!vivo) return;
      buscador = setInterval(() => void buscarNuevos(), CADA_MS);
    }
    async function buscarNuevos() {
      const hasta = Timestamp.fromMillis(ahoraDelMundo() - MARGEN_MS);
      try {
        const q = await getDocs(query(collection(db, ruta), where('visibleDesde', '>', Timestamp.fromMillis(ultimo.current)), where('visibleDesde', '<=', hasta), orderBy('visibleDesde'), limit(100)));
        if (!vivo || q.empty) return;
        const nuevos = q.docs.map(leerMensaje);
        ultimo.current = Math.max(ultimo.current, ...nuevos.map((m) => m.visibleDesdeMs));
        alFinal.current = estaAlFinal();
        const unidos = unirMensajes(ahoraEnMensajes.current, nuevos);
        // Al final de la charla se descarta lo viejo para que no pese; si se está leyendo más arriba, no se toca nada.
        const r = alFinal.current ? recortarVentana(unidos, MAXIMO_EN_VENTANA) : { mensajes: unidos, descartoAlgo: false };
        if (r.descartoAlgo) setHayAnteriores(true);
        poner(r.mensajes);
      } catch {
        // Sin conexión o sin permiso: se vuelve a intentar en el próximo ciclo.
      }
    }
    void inicio();
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 500);
    return () => {
      vivo = false;
      clearInterval(buscador);
      clearInterval(reloj);
    };
  }, [ruta]);

  // Después de dibujar: si se pidieron mensajes anteriores se conserva dónde estaba la lectura; si no, y se estaba al final, se baja.
  useLayoutEffect(() => {
    const el = lista.current;
    if (!el) return;
    if (ajuste.current) {
      el.scrollTop = el.scrollHeight - ajuste.current.alto + ajuste.current.top;
      ajuste.current = null;
    } else if (alFinal.current) el.scrollTop = el.scrollHeight;
  }, [mensajes]);

  // Lo que se ve queda leído.
  useEffect(() => {
    const ultimoVisto = mensajes.length ? Math.max(...mensajes.map((m) => m.visibleDesdeMs)) : 0;
    if (ultimoVisto) marcarLeido(uid, canal.id, ultimoVisto);
  }, [mensajes, uid, canal.id]);

  async function cargarAnteriores() {
    const primero = ahoraEnMensajes.current[0];
    if (!primero || cargandoAnteriores) return;
    setCargandoAnteriores(true);
    const el = lista.current;
    try {
      const q = await getDocs(query(collection(db, ruta), where('visibleDesde', '<=', Timestamp.fromMillis(primero.visibleDesdeMs)), orderBy('visibleDesde', 'desc'), limit(TAMANO_DE_PAGINA + 1)));
      const viejos = q.docs.map(leerMensaje).reverse();
      ajuste.current = el ? { alto: el.scrollHeight, top: el.scrollTop } : null;
      alFinal.current = false;
      poner(unirMensajes(ahoraEnMensajes.current, viejos));
      setHayAnteriores(q.size > TAMANO_DE_PAGINA);
    } catch {
      // Sin conexión: se puede volver a intentar subiendo otra vez.
    } finally {
      setCargandoAnteriores(false);
    }
  }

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
        alFinal.current = true;
        poner(unirMensajes(ahoraEnMensajes.current, [propio]));
      }
      setTexto('');
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No pudimos enviar el mensaje.'));
    } finally {
      setEnviando(false);
    }
  }

  const resp = respuestaMinimaMs(mensajes);
  const conNombre = canal.tipo === 'empresa' || canal.tipo === 'conversacion';
  return (
    <section className="chat" aria-label={`Charla: ${canal.titulo}`}>
      <header className="chat-cabecera">
        <button type="button" className="chat-volver" onClick={volver} aria-label="Volver a Canales">‹</button>
        <span className="avatar" aria-hidden="true">{iniciales(canal.titulo)}</span>
        <div className="chat-quien">
          <h2 className="chat-titulo">{canal.titulo}</h2>
          <p className="chat-integrantes">
            {canal.miembros.length ? textoDeIntegrantes(canal.miembros, participa) : canal.subtitulo}
            {canal.lugar ? ` · ${NOMBRE_DE_LUGAR[canal.lugar]}` : ''}
            {resp !== null && participa && ` · RESP. MÍN. ${textoDuracion(resp)}`}
          </p>
        </div>
        <span className={participa ? 'pastilla participa' : 'pastilla'}>{participa ? 'Participás' : 'Solo lectura'}</span>
      </header>

      <div
        className="chat-mensajes"
        ref={lista}
        onScroll={(e) => {
          if (e.currentTarget.scrollTop < 60 && hayAnteriores && !cargandoAnteriores) void cargarAnteriores();
        }}
      >
        {hayAnteriores && (
          <button type="button" className="chat-anteriores" disabled={cargandoAnteriores} onClick={() => void cargarAnteriores()}>
            {cargandoAnteriores ? 'Cargando…' : 'Cargar mensajes anteriores'}
          </button>
        )}
        {cargando && <p className="vacio centrado">Cargando…</p>}
        {!cargando && mensajes.length === 0 && <p className="vacio centrado">Sin mensajes todavía.</p>}
        <ul className="burbujas">
          {mensajes.map((m) => {
            const estado = estadoDeMensaje(m, ahora);
            const mio = m.de === 'jugador';
            return (
              <li key={m.id} className={mio ? 'burbuja mio' : 'burbuja suyo'}>
                {conNombre && !mio && m.nombre && <span className="burbuja-nombre">{m.nombre}</span>}
                <span className="burbuja-texto">{m.texto}</span>
                <span className="burbuja-pie">
                  {estado} {hora(mio ? m.txMs : m.rxMs)}
                  {estado === 'TX' && ` · confirmación en ${segundosParaAck(m, ahora)} s`}
                </span>
              </li>
            );
          })}
        </ul>
        {participa && esperandoRespuesta(mensajes) && <p className="alerta chat-espera">ESPERANDO…</p>}
      </div>

      {participa ? (
        <form
          className="chat-redactar"
          onSubmit={(ev) => {
            ev.preventDefault();
            void enviar();
          }}
        >
          <textarea className="chat-campo" value={texto} maxLength={1000} rows={1} placeholder="Escribir…" aria-label="Mensaje" onChange={(e) => setTexto(e.target.value)} />
          <button type="submit" className="boton chat-enviar" disabled={!texto.trim() || enviando}>
            {enviando ? '…' : 'Enviar'}
          </button>
          {error && <p className="error chat-error">{error}</p>}
        </form>
      ) : (
        <p className="chat-solo-lectura">Solo lectura: es una charla de tu equipo con otras personas. Vos no participás.</p>
      )}
    </section>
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
