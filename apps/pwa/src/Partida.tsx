import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { doc, getDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { ejecutar } from './api.js';
import { AjustesDeIA, useIA } from './AjustesDeIA.js';
import { puedeCrearEmpresa } from './ia.js';
import { Panel } from './Panel.js';
import type { PestanaId } from './pestanas.js';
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

/** Alcance reducido para la presentación (Isidoro, 29/12/2026): al crear la empresa solo se ofrece logística. */
const RUBROS = [{ valor: 'Logística', detalle: 'Mover carga entre la Tierra, la órbita y la Luna' }] as const;

/** Operaciones, la pantalla principal: si todavía no hay empresa se la crea; si hay, el estado de la empresa. */
export function Partida({ uid, irA, abrirAjustes }: { uid: string; irA: (p: PestanaId) => void; abrirAjustes: () => void }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [nombre, setNombre] = useState('');
  const [elegido, setElegido] = useState<string>(RUBROS[0].valor);
  const [error, setError] = useState<string | null>(null);
  const [creando, setCreando] = useState(false);
  const { situacion } = useIA(uid);

  const cargar = useCallback(() => leer(uid).then(setEstado), [uid]);
  useEffect(() => {
    // El mundo se pone al día al abrir la app (ponerAlDia.ts); acá solo se lee lo que hay.
    void cargar();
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
  if (estado.tipo === 'con-partida') return <Panel uid={uid} irA={irA} abrirAjustes={abrirAjustes} />;
  // Sin una IA que ande no se crea la empresa: el primer miembro y todo lo que sigue necesitan pensar.
  if (situacion.tipo === 'cargando') return <p className="vacio">Cargando…</p>;
  if (!puedeCrearEmpresa(situacion)) {
    return <AjustesDeIA uid={uid} intro="Antes de crear tu empresa necesitás tu propia API key de IA: tu equipo piensa con ella y los tokens los pagás vos a tu proveedor. Elegí el proveedor y el modelo que quieras." />;
  }
  const rubro = elegido;
  const valido = nombre.trim() !== '';
  return (
    <form
      className="formulario"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (valido) void crear(rubro);
      }}
    >
      <p className="intro">Todavía no tenés una empresa. Elegí cómo se llama tu empresa de logística espacial.</p>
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
        </div>
      </fieldset>
      <button type="submit" className="boton" disabled={!valido || creando}>
        {creando ? 'Creando…' : 'Crear empresa'}
      </button>
      {error && <p className="error">{error}</p>}
    </form>
  );
}
