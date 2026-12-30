import { PantallaAdmin } from './Administracion.js';
import { useEffect, useState } from 'react';
import { useVersionNueva } from './actualizacion.js';
import { Cargando } from './Cargando.js';
import { useEnLinea } from './conexion.js';
import { Ajustes } from './Ajustes.js';
import { pantallaDeLaDireccion, type PantallaDeAjustes } from './ajustes.js';
import { textoDeCabecera } from './cabecera.js';
import { Canales } from './Canales.js';
import { Engranaje } from './Engranaje.js';
import { Equipo } from './Equipo.js';
import { Ingreso } from './Ingreso.js';
import { Partida } from './Partida.js';
import { PlenoContext } from './pleno.js';
import { PESTANAS, pestanaDeLaDireccion, type PestanaId } from './pestanas.js';
import { usePonerAlDia } from './ponerAlDia.js';
import { usePlataformaDetenida, useRelojDelMundo } from './relojDelMundo.js';
import { salir, useSesion } from './sesion.js';
import { useNombreDeEmpresa } from './useNombreDeEmpresa.js';

export function App() {
  const { estado, error, reintentarPerfil } = useSesion();
  if (estado.tipo === 'cargando') return <Cargando />;
  if (estado.tipo === 'sin-sesion') return <Ingreso aviso={error} />;
  if (estado.tipo === 'sin-perfil') {
    return (
      <div className="consola carga" role="alert">
        <div className="carga-texto">
          <span className="carga-marca">Light Delay</span>
          <p className="carga-demora">No pudimos preparar tu cuenta.</p>
          <p>Es probable que sea la señal. Tu sesión sigue abierta.</p>
          <button type="button" className="carga-reintentar" onClick={reintentarPerfil}>
            Reintentar
          </button>{' '}
          <button type="button" className="carga-reintentar" onClick={() => void salir()}>
            Salir
          </button>
        </div>
      </div>
    );
  }
  return <Consola uid={estado.usuario.uid} />;
}

function Consola({ uid }: { uid: string }) {
  const [esAdmin, setEsAdmin] = useState(() => location.hash === '#admin');
  useEffect(() => {
    const alCambiar = () => setEsAdmin(location.hash === '#admin');
    addEventListener('hashchange', alCambiar);
    return () => removeEventListener('hashchange', alCambiar);
  }, []);
  const [activa, setActivaPestana] = useState<PestanaId>(() => pestanaDeLaDireccion(location.search));
  // Ajustes (engranaje de la cabecera). `#diagnostico` en la dirección abre directo el diagnóstico.
  const [ajustes, setAjustes] = useState<PantallaDeAjustes | null>(() => pantallaDeLaDireccion(location.hash));
  // Una charla abierta ocupa toda la pantalla, sin el título de la pestaña.
  const [pleno, setPleno] = useState(false);
  const setActiva = (p: PestanaId) => {
    setAjustes(null);
    setActivaPestana(p);
  };
  useRelojDelMundo(uid);
  const detenida = usePlataformaDetenida();
  usePonerAlDia();
  const enLinea = useEnLinea();
  const { hayNueva, recargar } = useVersionNueva();
  const nombreDeEmpresa = useNombreDeEmpresa(uid);
  const cabecera = textoDeCabecera(nombreDeEmpresa);
  const pestana = PESTANAS.find((p) => p.id === activa) ?? PESTANAS[0];

  if (esAdmin) return <PantallaAdmin />;
  return (
    <div className="consola">
      <header className="cabecera">
        <div className="identidad">
          <span className="marca" title={cabecera.titulo}>{cabecera.titulo}</span>
          {cabecera.marca && <span className="marca-juego">{cabecera.marca}</span>}
        </div>
        <span className="hora" aria-label="Hora de la Tierra">TIERRA UTC−3</span>
        <button type="button" className="ajustes" aria-label="Ajustes" aria-pressed={ajustes !== null} onClick={() => setAjustes(ajustes === null ? 'indice' : null)}>
          <Engranaje />
        </button>
      </header>

      {hayNueva && (
        <p className="sin-conexion" role="status">
          Hay una versión nueva.{' '}
          <button type="button" className="boton" onClick={recargar}>Recargar</button>
        </p>
      )}
      {detenida && <p className="sin-conexion" role="status">La plataforma está en pausa por ahora. Tu empresa queda como estaba y sigue cuando vuelva.</p>}
      {!enLinea && <p className="sin-conexion" role="status">Sin conexión: ves lo último que se guardó. Los pedidos y mensajes se pueden enviar cuando vuelva.</p>}

      <main className={pleno && ajustes === null ? 'contenido pleno' : 'contenido'} id={`panel-${pestana.id}`} role="tabpanel" aria-labelledby={`tab-${pestana.id}`}>
        {ajustes !== null ? (
          <Ajustes uid={uid} pantalla={ajustes} nombreDeEmpresa={cabecera.marca === null ? null : cabecera.titulo} ir={setAjustes} />
        ) : (
          <PlenoContext.Provider value={setPleno}>
            {!pleno && <h1 className="titulo">{pestana.titulo}</h1>}
            {pestana.id === 'operaciones' ? <Partida uid={uid} abrirAjustes={() => setAjustes('juego')} /> : pestana.id === 'equipo' ? <Equipo uid={uid} /> : <Canales uid={uid} />}
          </PlenoContext.Provider>
        )}
      </main>

      <nav className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            id={`tab-${p.id}`}
            role="tab"
            type="button"
            aria-selected={ajustes === null && p.id === activa}
            aria-controls={`panel-${p.id}`}
            className={ajustes === null && p.id === activa ? 'pestana activa' : 'pestana'}
            onClick={() => setActiva(p.id)}
          >
            {p.titulo}
          </button>
        ))}
      </nav>
    </div>
  );
}
