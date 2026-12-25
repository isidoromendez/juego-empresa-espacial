import { EMPRESA_DEL_JUGADOR, mundoDe, textoFechaJuego } from '@light-delay/modelo';
import { addDoc, collection, onSnapshot, orderBy, query, serverTimestamp, type Timestamp } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ejecutar } from './api.js';
import { db } from './firebase.js';
import { textoCreditos } from './mapa.js';
import { MAXIMO_DE_NOTA, textoDeNota } from './notas.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';
import { CanalAbierto, type DestinoDeCanal } from './Canales.js';

interface Persona {
  id: string;
  nombre: string;
  puesto: string;
  sueldo: number;
  trato: string[];
}
interface Nota {
  id: string;
  texto: string;
  creadoEnMs: number | null;
}

const base = (uid: string) => `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/legajos`;

/** Pestaña Equipo: la lista de personas y, al tocar una, su legajo con notas fechadas (PR 2.5). Conseguir gente nueva no se hace desde acá: se le pide a quien corresponda (RRHH) hablando con esa persona. */
export function Equipo({ uid }: { uid: string }) {
  const [personas, setPersonas] = useState<Persona[] | null>(null);
  const [abierta, setAbierta] = useState<string | null>(null);
  const [hablando, setHablando] = useState<DestinoDeCanal | null>(null);

  useEffect(
    () =>
      onSnapshot(
        collection(db, base(uid)),
        (q) =>
          setPersonas(
            q.docs.map((d) => ({
              id: d.id,
              nombre: String(d.get('nombre')),
              puesto: String(d.get('puesto')),
              sueldo: Number(d.get('sueldo')),
              trato: (d.get('trato') as string[] | undefined) ?? [],
            })),
          ),
        () => setPersonas([]), // sin partida, las reglas niegan la lectura
      ),
    [uid],
  );

  if (personas === null) return <p className="vacio">Cargando…</p>;
  if (personas.length === 0) return <p className="vacio">Todavía no hay nadie en el equipo.</p>;
  if (hablando) return <CanalAbierto uid={uid} destino={hablando} volver={() => setHablando(null)} />;
  const elegida = personas.find((p) => p.id === abierta);
  if (elegida) return <Legajo uid={uid} persona={elegida} volver={() => setAbierta(null)} hablar={() => setHablando({ personaId: elegida.id })} />;

  return (
    <>
      <button type="button" className="boton" onClick={() => setHablando({ equipo: true })}>
        Hablar con todo el equipo
      </button>
      <ul className="lista lista-toque" style={{ marginTop: 12 }}>
        {personas.map((p) => (
          <li key={p.id} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="fila" style={{ flex: 1 }} onClick={() => setAbierta(p.id)}>
              <span>{p.nombre}</span> <span className="vacio">{p.puesto}</span>
            </button>
            <button type="button" className="boton" aria-label={`Hablar con ${p.nombre}`} onClick={() => setHablando({ personaId: p.id })}>
              Hablar
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Legajo({ uid, persona, volver, hablar }: { uid: string; persona: Persona; volver: () => void; hablar: () => void }) {
  const [notas, setNotas] = useState<Nota[]>([]);
  const [texto, setTexto] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirma, setConfirma] = useState(false);
  const [despidiendo, setDespidiendo] = useState(false);
  const ruta = `${base(uid)}/${persona.id}/notas`;

  useEffect(
    () =>
      onSnapshot(
        query(collection(db, ruta), orderBy('creadoEn', 'desc')),
        (q) =>
          setNotas(
            q.docs.map((d) => ({
              id: d.id,
              texto: String(d.get('texto')),
              // Mientras el servidor no confirma la hora, la nota queda sin fecha.
              creadoEnMs: (d.get('creadoEn') as Timestamp | null)?.toMillis() ?? null,
            })),
          ),
        () => setNotas([]),
      ),
    [ruta],
  );

  async function despedir() {
    setDespidiendo(true);
    setError(null);
    try {
      await ejecutar({ tipo: 'despedir', personaId: persona.id });
      volver();
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No pudimos despedir.'));
      setDespidiendo(false);
    }
  }

  const limpio = textoDeNota(texto);

  async function guardar() {
    if (!limpio) return;
    setGuardando(true);
    setError(null);
    try {
      await addDoc(collection(db, ruta), { texto: limpio, creadoEn: serverTimestamp() });
      setTexto('');
    } catch {
      setError('No pudimos guardar la nota. Probá de nuevo.');
    } finally {
      setGuardando(false);
    }
  }

  return (
    <>
      <button type="button" className="boton" onClick={volver}>
        Volver
      </button>
      <h2 className="subtitulo" style={{ marginTop: 16 }}>{persona.nombre}</h2>
      <p className="vacio">{persona.puesto}</p>
      <button type="button" className="boton" style={{ marginTop: 12 }} onClick={hablar}>
        Hablar con {persona.nombre}
      </button>
      <dl className="datos" style={{ marginTop: 12 }}>
        <dt>Sueldo</dt>
        <dd>{textoCreditos(persona.sueldo)} por mes</dd>
        <dt>Trato</dt>
        <dd>{persona.trato.length ? persona.trato.join(', ') : 'recién se conocen'}</dd>
      </dl>

      <section className="bloque" aria-label="Despedir">
        {confirma ? (
          <p className="informe">
            Despedir a {persona.nombre}. Se le paga un mes de sueldo ({textoCreditos(persona.sueldo)}) ahora y no se puede deshacer.{' '}
            <button type="button" className="boton" disabled={despidiendo} onClick={() => void despedir()}>
              {despidiendo ? 'Despidiendo…' : 'Confirmar'}
            </button>{' '}
            <button type="button" className="boton" onClick={() => setConfirma(false)}>Cancelar</button>
          </p>
        ) : (
          <button type="button" className="boton" onClick={() => setConfirma(true)}>Despedir</button>
        )}
      </section>

      <section className="bloque" aria-label="Bitácora">
        <h3 className="subtitulo">Bitácora</h3>
        <form
          onSubmit={(ev) => {
            ev.preventDefault();
            void guardar();
          }}
        >
          <textarea
            className="nota-texto"
            value={texto}
            maxLength={MAXIMO_DE_NOTA}
            rows={3}
            placeholder="Una nota sobre esta persona…"
            onChange={(e) => setTexto(e.target.value)}
          />
          <button type="submit" className="boton" disabled={!limpio || guardando}>
            {guardando ? 'Guardando…' : 'Guardar nota'}
          </button>
          {error && <p className="error">{error}</p>}
        </form>
        {notas.length === 0 ? (
          <p className="vacio" style={{ marginTop: 12 }}>Sin notas todavía.</p>
        ) : (
          <ul className="lista notas">
            {notas.map((n) => (
              <li key={n.id}>
                <span className="vacio">{n.creadoEnMs === null ? 'guardando…' : textoFechaJuego(n.creadoEnMs)}</span>
                <span>{n.texto}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
