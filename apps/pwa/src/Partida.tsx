import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { doc, getDoc } from 'firebase/firestore';
import { useCallback, useEffect, useState } from 'react';
import { ejecutar } from './api.js';
import { db } from './firebase.js';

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

/** Contenido de Operaciones hasta que exista la vista general (PR 2.4): crear la partida y ver lo básico. */
export function Partida({ uid }: { uid: string }) {
  const [estado, setEstado] = useState<Estado>({ tipo: 'cargando' });
  const [nombre, setNombre] = useState('');
  const [rubro, setRubro] = useState('');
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

  async function crear() {
    setCreando(true);
    setError(null);
    try {
      await ejecutar({ tipo: 'crearPartida', nombreEmpresa: nombre, rubro });
      await cargar();
    } catch (e) {
      setError((e as { message?: string }).message ?? 'No pudimos crear la partida.');
    } finally {
      setCreando(false);
    }
  }

  if (estado.tipo === 'cargando') return <p className="vacio">Cargando…</p>;
  if (estado.tipo === 'con-partida') {
    const r = estado.resumen;
    return (
      <>
        <h2>{r.nombre}</h2>
        <p className="vacio">Rubro: {r.rubro}</p>
        <p className="vacio">Caja: {r.caja === null ? '—' : `${r.caja.toLocaleString('es-AR')} créditos`}</p>
        <p className="vacio">Nave alquilada: {r.nave ?? '—'}</p>
      </>
    );
  }
  const valido = nombre.trim() !== '' && rubro.trim() !== '';
  return (
    <form
      onSubmit={(ev) => {
        ev.preventDefault();
        if (valido) void crear();
      }}
    >
      <p className="vacio">Todavía no tenés una empresa. ¿Cómo se llama y a qué se dedica?</p>
      <p>
        <label>
          Nombre
          <input value={nombre} maxLength={60} onChange={(e) => setNombre(e.target.value)} />
        </label>
      </p>
      <p>
        <label>
          Rubro
          <input value={rubro} maxLength={60} onChange={(e) => setRubro(e.target.value)} />
        </label>
      </p>
      <button type="submit" className="boton" disabled={!valido || creando}>
        {creando ? 'Creando…' : 'Crear empresa'}
      </button>
      {error && <p className="vacio">{error}</p>}
    </form>
  );
}
