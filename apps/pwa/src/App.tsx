import { useState } from 'react';
import { useEnLinea } from './conexion.js';
import { AvisoDePrivacidad } from './AvisoDePrivacidad.js';
import { textoDeCabecera } from './cabecera.js';
import { Canales } from './Canales.js';
import { Diagnostico } from './Diagnostico.js';
import { Equipo } from './Equipo.js';
import { Ingreso } from './Ingreso.js';
import { Partida } from './Partida.js';
import { Hoy } from './Hoy.js';
import { PESTANAS, pestanaDeLaDireccion, type PestanaId } from './pestanas.js';
import { usePonerAlDia } from './ponerAlDia.js';
import { salir, useSesion } from './sesion.js';
import { useNombreDeEmpresa } from './useNombreDeEmpresa.js';

export function App() {
  const { estado, error } = useSesion();
  if (estado.tipo === 'cargando') return <div className="consola" aria-busy="true" />;
  if (estado.tipo === 'sin-sesion') return <Ingreso aviso={error} />;
  return <Consola uid={estado.usuario.uid} />;
}

function Consola({ uid }: { uid: string }) {
  const [activa, setActivaPestana] = useState<PestanaId>(() => pestanaDeLaDireccion(location.search));
  // Diagnóstico y costo de IA: se llega desde Hoy (en la app instalada no hay barra de dirección) o con #diagnostico.
  const [diagnostico, setDiagnostico] = useState(location.hash === '#diagnostico');
  const setActiva = (p: PestanaId) => {
    setDiagnostico(false);
    setActivaPestana(p);
  };
  usePonerAlDia();
  const enLinea = useEnLinea();
  const cabecera = textoDeCabecera(useNombreDeEmpresa(uid));
  const pestana = PESTANAS.find((p) => p.id === activa) ?? PESTANAS[0];

  return (
    <div className="consola">
      <header className="cabecera">
        <div className="identidad">
          <span className="marca" title={cabecera.titulo}>{cabecera.titulo}</span>
          {cabecera.marca && <span className="marca-juego">{cabecera.marca}</span>}
        </div>
        <span className="hora" aria-label="Hora de la Tierra">TIERRA UTC−3</span>
        <button type="button" className="salir" onClick={() => void salir()}>
          Salir
        </button>
      </header>

      {!enLinea && <p className="sin-conexion" role="status">Sin conexión: ves lo último que se guardó. Los pedidos y mensajes se pueden enviar cuando vuelva.</p>}

      <main className="contenido" id={`panel-${pestana.id}`} role="tabpanel" aria-labelledby={`tab-${pestana.id}`}>
        {diagnostico ? (
          <>
            <button type="button" className="boton" onClick={() => setDiagnostico(false)}>Volver</button>
            <Diagnostico uid={uid} />
          </>
        ) : (
          <>
            <h1 className="titulo">{pestana.titulo}</h1>
            {pestana.id === 'operaciones' ? <Partida uid={uid} /> : pestana.id === 'equipo' ? <Equipo uid={uid} /> : pestana.id === 'canales' ? <Canales uid={uid} /> : pestana.id === 'hoy' ? <Hoy uid={uid} irA={setActiva} abrirDiagnostico={() => setDiagnostico(true)} /> : null}
          </>
        )}
        <AvisoDePrivacidad />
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
