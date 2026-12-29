import { MODELOS_SUGERIDOS, NOMBRE_DE_PROVEEDOR, PROVEEDORES_IA, type ConfigDeIALeida, type ProveedorIA } from '@light-delay/modelo';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { pedirIA } from './apiIA.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';
import { db } from './firebase.js';
import { type SituacionDeIA, situacionDeIA } from './ia.js';

/** La IA del jugador: `undefined` mientras carga, `null` si no cargó ninguna. */
export function useIA(uid: string): { config: ConfigDeIALeida | null | undefined; esAdministrador: boolean | undefined; situacion: SituacionDeIA } {
  const [config, setConfig] = useState<ConfigDeIALeida | null | undefined>(undefined);
  const [esAdministrador, setEsAdministrador] = useState<boolean | undefined>(undefined);
  useEffect(() => onSnapshot(doc(db, `usuarios/${uid}/ia/config`), (d) => setConfig(d.exists() ? (d.data() as ConfigDeIALeida) : null), () => setConfig(null)), [uid]);
  useEffect(() => {
    // Solo hace falta saber si es administrador cuando no cargó una IA propia.
    if (config !== null) return;
    void pedirIA({ tipo: 'estado' }).then((r) => setEsAdministrador(r.tipo === 'estado' ? r.esAdministrador : false)).catch(() => setEsAdministrador(false));
  }, [config === null]);
  return { config, esAdministrador, situacion: situacionDeIA(config, config === null ? esAdministrador : false) };
}

/** Formulario para cargar o cambiar el proveedor, el modelo y la API key. */
export function AjustesDeIA({ uid, intro }: { uid: string; intro?: string }) {
  const { config } = useIA(uid);
  const [proveedor, setProveedor] = useState<ProveedorIA>('google');
  const [modelo, setModelo] = useState<string>(MODELOS_SUGERIDOS.google[0]!);
  const [clave, setClave] = useState('');
  const [baseUrl, setBaseUrl] = useState('');
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  function elegir(p: ProveedorIA) {
    setProveedor(p);
    setModelo(MODELOS_SUGERIDOS[p][0] ?? '');
  }

  async function guardar() {
    setTrabajando(true);
    setEstado('Probando la key…');
    try {
      const r = await pedirIA({ tipo: 'guardar', proveedor, modelo, clave, ...(proveedor === 'compatible' ? { baseUrl } : {}) });
      setClave('');
      setEstado(r.tipo === 'guardada' ? `Listo: se probó y quedó guardada (termina en ${r.ultimos4}).` : '');
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo guardar.'));
    } finally {
      setTrabajando(false);
    }
  }

  async function borrar() {
    setTrabajando(true);
    try {
      await pedirIA({ tipo: 'borrar' });
      setEstado('Se borró tu key. Hasta que cargues otra, tu equipo no puede pensar.');
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo borrar.'));
    } finally {
      setTrabajando(false);
    }
  }

  const valido = modelo.trim() !== '' && clave.trim().length >= 8 && (proveedor !== 'compatible' || baseUrl.trim() !== '');
  return (
    <section className="bloque" aria-label="Inteligencia artificial">
      <h3 className="subtitulo">Inteligencia artificial</h3>
      <p className="vacio">{intro ?? 'Tu equipo piensa con tu propia API key: los tokens los pagás vos a tu proveedor. Elegí el proveedor y el modelo que quieras.'}</p>
      {config && (
        <p className="ia-actual">
          <strong>{NOMBRE_DE_PROVEEDOR[config.proveedor]}</strong> · {config.modelo} · key terminada en {config.ultimos4}
          {config.estado !== 'ok' && <span className="vacio"> · {config.estado === 'invalida' ? 'rechazada' : config.estado === 'sin-credito' ? 'sin crédito o límite' : 'último pedido falló'}</span>}
        </p>
      )}
      <form className="formulario" onSubmit={(ev) => { ev.preventDefault(); if (valido) void guardar(); }}>
        <label className="campo">
          <span className="etiqueta">Proveedor</span>
          <select className="entrada" value={proveedor} onChange={(e) => elegir(e.target.value as ProveedorIA)}>
            {PROVEEDORES_IA.map((p) => <option key={p} value={p}>{NOMBRE_DE_PROVEEDOR[p]}</option>)}
          </select>
        </label>
        <label className="campo">
          <span className="etiqueta">Modelo</span>
          <input className="entrada" value={modelo} list="ia-modelos" maxLength={120} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setModelo(e.target.value)} />
          <datalist id="ia-modelos">{MODELOS_SUGERIDOS[proveedor].map((m) => <option key={m} value={m} />)}</datalist>
        </label>
        {proveedor === 'compatible' && (
          <label className="campo">
            <span className="etiqueta">Dirección base (https)</span>
            <input className="entrada" value={baseUrl} placeholder="https://openrouter.ai/api/v1" autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setBaseUrl(e.target.value)} />
          </label>
        )}
        <label className="campo">
          <span className="etiqueta">API key</span>
          <input className="entrada" type="password" value={clave} maxLength={400} autoComplete="off" autoCapitalize="off" spellCheck={false} onChange={(e) => setClave(e.target.value)} />
        </label>
        <button type="submit" className="boton" disabled={!valido || trabajando}>{config ? 'Probar y reemplazar' : 'Probar y guardar'}</button>
        {config && <button type="button" className="boton" disabled={trabajando} onClick={() => void borrar()}>Borrar mi key</button>}
      </form>
      {estado && <p className="vacio" role="status">{estado}</p>}
      <p className="vacio">La key se prueba con una llamada mínima, se guarda cifrada en el servidor y nunca vuelve a mostrarse completa.</p>
    </section>
  );
}

/** Aviso arriba de Operaciones cuando el mundo no puede pensar o hay algo para revisar. */
export function AvisoDeIA({ uid, abrirAjustes }: { uid: string; abrirAjustes: () => void }) {
  const { situacion } = useIA(uid);
  if (situacion.tipo === 'falta' || situacion.tipo === 'rechazada' || situacion.tipo === 'aviso') {
    const pausa = situacion.tipo !== 'aviso';
    const texto = situacion.tipo === 'falta' ? 'Cargá tu API key de IA para que tu equipo pueda pensar.' : situacion.mensaje;
    return (
      <section className={`aviso-ia${pausa ? ' aviso-ia-pausa' : ''}`} role="status">
        <p><strong>{pausa ? 'Tu empresa está en pausa para lo que necesita IA.' : 'Revisá tu IA.'}</strong> {texto}</p>
        {pausa && <p className="vacio">El reloj y la economía siguen; tu equipo no lee, decide ni contesta hasta que haya una key que ande.</p>}
        <button type="button" className="boton boton-chico" onClick={abrirAjustes}>Ir a Ajustes</button>
      </section>
    );
  }
  return null;
}
