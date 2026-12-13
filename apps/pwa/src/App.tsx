import { useState } from 'react';
import { Canales } from './Canales.js';
import { Diagnostico } from './Diagnostico.js';
import { Equipo } from './Equipo.js';
import { Ingreso } from './Ingreso.js';
import { Partida } from './Partida.js';
import { Hoy } from './Hoy.js';
import { PESTANAS, pestanaDeLaDireccion, type PestanaId } from './pestanas.js';
import { salir, useSesion } from './sesion.js';

export function App() {
  const { estado, error } = useSesion();
  if (estado.tipo === 'cargando') return <div className="consola" aria-busy="true" />;
  if (estado.tipo === 'sin-sesion') return <Ingreso aviso={error} />;
  return <Consola uid={estado.usuario.uid} />;
}

function Consola({ uid }: { uid: string }) {
  const [activa, setActiva] = useState<PestanaId>(() => pestanaDeLaDireccion(location.search));
  const pestana = PESTANAS.find((p) => p.id === activa) ?? PESTANAS[0];

  return (
    <div className="consola">
      <header className="cabecera">
        <span className="marca">LIGHT DELAY</span>
        <span className="hora" aria-label="Hora de la Tierra">TIERRA UTC−3</span>
        <button type="button" className="salir" onClick={() => void salir()}>
          Salir
        </button>
      </header>

      <main className="contenido" id={`panel-${pestana.id}`} role="tabpanel" aria-labelledby={`tab-${pestana.id}`}>
        {location.hash === '#diagnostico' ? (
          <Diagnostico />
        ) : (
          <>
            <h1 className="titulo">{pestana.titulo}</h1>
            {pestana.id === 'operaciones' ? <Partida uid={uid} /> : pestana.id === 'equipo' ? <Equipo uid={uid} /> : pestana.id === 'canales' ? <Canales uid={uid} /> : pestana.id === 'hoy' ? <Hoy uid={uid} irA={setActiva} /> : null}
          </>
        )}
      </main>

      <nav className="pestanas" role="tablist" aria-label="Secciones">
        {PESTANAS.map((p) => (
          <button
            key={p.id}
            id={`tab-${p.id}`}
            role="tab"
            type="button"
            aria-selected={p.id === activa}
            aria-controls={`panel-${p.id}`}
            className={p.id === activa ? 'pestana activa' : 'pestana'}
            onClick={() => setActiva(p.id)}
          >
            {p.titulo}
          </button>
        ))}
      </nav>
    </div>
  );
}
