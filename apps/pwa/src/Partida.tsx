import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { doc, getDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { ejecutar } from './api.js';
import { Panel } from './Panel.js';
import { db } from './firebase.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

interface Resumen {
  nombre: string;
  rubro: string;
  caja: number | null;
  nave: string | null;
}

type Estado = { tipo: 'cargando' } | { tipo: 'sin-partida' } | { tipo: 'con-partida'; resumen: Resumen };

async function leer(uid: string): Promise<Estado> {
  const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
  try {
    const e = await getDoc(doc(db, base));
    if (!e.exists()) return { tipo: 'sin-partida' };
    const f = await getDoc(doc(db, `${base}/privado/finanzas`));
    const a = await getDoc(doc(db, `${base}/activos/a-nave`));
    return {
      tipo: 'con-partida',
      resumen: {
        nombre: String(e.get('nombre')),
        rubro: String(e.get('rubro')),
        caja: f.exists() ? Number(f.get('caja')) : null,
        nave: a.exists() ? String(a.get('matricula')) : null,
      },
    };
  } catch {
    // Sin mundo, las reglas niegan la lectura: es lo mismo que no tener partida.
    return { tipo: 'sin-partida' };
  }
}

const OTRO = '__otro__';

/** (propuesta) Plantillas hechas a mano (decisiones.md) más la salida libre: el rubro sigue siendo libre. */
const RUBROS = [
  { valor: 'Logística', detalle: 'Mover carga entre la Tierra, la órbita y la Luna' },
  { valor: 'Taller y astillero', detalle: 'Construir, alquilar y reparar naves' },
  { valor: 'Minería lunar', detalle: 'Extraer agua helada y regolito en la Luna' },
] as const;

/** Contenido de Operaciones hasta que exista la vista general (PR 2.4): crear la partida y ver lo básico. */
export function Partida({ uid }: { uid: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [nombre, setNombre] = useState('');
  const [elegido, setElegido] = useState<string>(RUBROS[0]!.valor);
  const [libre, setLibre] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);

  const cargar = useCallback(() => leer(uid).then(setEstado), [uid]);
  useEffect(() => {
    // Al abrir la app, el mundo se pone al día (los pagos que pasaron mientras no estabas) y recién ahí se muestra.
    void (async () => {
      const antes = await leer(uid);
      if (antes.tipo === 'con-partida') {
        try {
          await ejecutar({ tipo: 'abrirSesion' });
        } catch {
          // Si falla, se muestra lo último que se sabía.
        }
        setEstado(await leer(uid));
      } else {
        setEstado(antes);
      }
    })();
  }, [uid]);

  async function crear(rubro: string) {
    setCreando(true);
    setError(null);
    try {
      await ejecutar({ tipo: 'crearPartida', nombreEmpresa: nombre, rubro });
      await cargar();
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No pudimos crear la partida.'));
    } finally {
      setCreando(false);
    }
  }

  if (estado.tipo === 'cargando') return <p className="vacio">Cargando…</p>;
  if (estado.tipo === 'con-partida') return <Panel uid={uid} />;
  const rubro = elegido === OTRO ? libre : elegido;
  const valido = nombre.trim() !== '' && rubro.trim() !== '';
  return (
    <form
      className="formulario"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (valido) void crear(rubro);
      }}
    >
      <p className="intro">Todavía no tenés una empresa. Elegí cómo se llama y a qué se dedica.</p>
      <label className="campo">
        <span className="etiqueta">Nombre</span>
        <input className="entrada" value={nombre} maxLength={60} autoComplete="off" onChange={(e) => setNombre(e.target.value)} />
      </label>
      <fieldset className="campo">
        <legend className="etiqueta">Rubro</legend>
        <div className="opciones">
          {RUBROS.map((r) => (
            <button key={r.valor} type="button" className="opcion" aria-pressed={elegido === r.valor} onClick={() => setElegido(r.valor)}>
              <span className="opcion-titulo">{r.valor}</span>
              <span className="opcion-detalle">{r.detalle}</span>
            </button>
          ))}
          <button type="button" className="opcion" aria-pressed={elegido === OTRO} onClick={() => setElegido(OTRO)}>
            <span className="opcion-titulo">Otro rubro</span>
            <span className="opcion-detalle">Lo describís vos y el juego lo arma</span>
          </button>
        </div>
        {elegido === OTRO && (
          <input className="entrada" value={libre} maxLength={60} placeholder="Por ejemplo: turismo orbital" aria-label="Tu rubro" autoComplete="off" onChange={(e) => setLibre(e.target.value)} />
        )}
      </fieldset>
      <button type="submit" className="boton" disabled={!valido || creando}>
        {creando ? 'Creando…' : 'Crear empresa'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
