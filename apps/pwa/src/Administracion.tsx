import type { RespuestaAdmin, SeccionAdmin } from '@light-delay/modelo';
import { useState } from 'react';
import { consultar } from './administracion.js';
import { AdelantarReloj } from './AdelantarReloj.js';
import { ForzarImprevisto } from './ForzarImprevisto.js';
import { atrasoEnMinutos, horaDeAdmin, renglonesDelMiembro } from './administracionVista.js';

type Mundos = Extract<RespuestaAdmin, { tipo: 'mundos' }>;
type Mundo = Extract<RespuestaAdmin, { tipo: 'mundo' }>;
type Miembro = Extract<RespuestaAdmin, { tipo: 'miembro' }>;

const pre = { whiteSpace: 'pre-wrap', wordBreak: 'break-word', margin: '2px 0 10px', fontFamily: 'var(--numeros)', fontSize: '0.8rem' } as const;

function Secciones({ secciones }: { secciones: readonly SeccionAdmin[] }) {
  return (
    <>
      {secciones.map((s, i) => (
        <section key={i} className="bloque">
          <h3 className="subtitulo">{s.titulo}</h3>
          {s.filas.map((f, j) => (
            <div key={j}>
              {f.etiqueta && <strong style={{ fontSize: '0.85rem' }}>{f.etiqueta}</strong>}
              <pre style={pre}>{f.valor}</pre>
            </div>
          ))}
        </section>
      ))}
    </>
  );
}

/**
 * Pantalla de administración (`#admin`). Solo la contesta el servidor a quien esté en la lista de administradores.
 * Mundos → un mundo (resumen y miembros) → un miembro (ficha completa y datos crudos). Eliminar un mundo pide escribir su id.
 */
export function PantallaAdmin() {
  const [mundos, setMundos] = useState<Mundos | null>(null);
  const [mundo, setMundo] = useState<Mundo | null>(null);
  const [miembro, setMiembro] = useState<Miembro | null>(null);
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [confirmar, setConfirmar] = useState('');

  async function pedir(consulta: Parameters<typeof consultar>[0]): Promise<RespuestaAdmin | null> {
    setTrabajando(true);
    setEstado('Consultando…');
    try {
      const r = await consultar(consulta);
      setEstado('');
      return r;
    } catch (e) {
      const { code, message } = e as { code?: string; message?: string };
      setEstado(code === 'functions/permission-denied' ? 'Esta cuenta no es de administración.' : `No se pudo: ${message ?? 'error'}`);
      return null;
    } finally {
      setTrabajando(false);
    }
  }
  const verMundos = async () => {
    const r = await pedir({ tipo: 'mundos' });
    if (r?.tipo === 'mundos') { setMundos(r); setMundo(null); setMiembro(null); }
  };
  const verMundo = async (mundoId: string) => {
    const r = await pedir({ tipo: 'mundo', mundoId });
    if (r?.tipo === 'mundo') { setMundo(r); setMiembro(null); setConfirmar(''); }
  };
  const verMiembro = async (mundoId: string, personaId: string) => {
    const r = await pedir({ tipo: 'miembro', mundoId, personaId });
    if (r?.tipo === 'miembro') setMiembro(r);
  };
  const eliminar = async (mundoId: string) => {
    const r = await pedir({ tipo: 'eliminar-mundo', mundoId, confirmacion: confirmar });
    if (r?.tipo === 'mundo-eliminado') {
      setMundo(null); setMiembro(null); setConfirmar('');
      await verMundos();
      setEstado(`Mundo ${mundoId} eliminado.`);
    }
  };

  return (
    <div className="consola">
      <main className="contenido">
        <p>
          <a className="boton" href="#" onClick={() => { location.hash = ''; }}>Volver al juego</a>
        </p>
        <h1 className="titulo">Administración</h1>
        <p>
          <button type="button" className="boton" disabled={trabajando} onClick={() => void verMundos()}>
            {mundos ? 'Actualizar mundos' : 'Ver mundos'}
          </button>
        </p>
        {estado && <p className="vacio">{estado}</p>}
        <AdelantarReloj />
        <ForzarImprevisto />

        {mundos && !mundo && (
          <ul className="lista">
            {mundos.mundos.length === 0 && <li className="vacio">No hay mundos.</li>}
            {mundos.mundos.map((m) => (
              <li key={m.mundoId}>
                <button type="button" className="boton" disabled={trabajando} onClick={() => void verMundo(m.mundoId)}>{m.mundoId}</button>{' '}
                <span className="vacio">{m.ultimaAperturaMs ? `abierto el ${horaDeAdmin(m.ultimaAperturaMs)}` : 'sin aperturas'}</span>
              </li>
            ))}
          </ul>
        )}

        {mundo && !miembro && (
          <>
            <p><button type="button" className="boton" onClick={() => setMundo(null)}>Volver a los mundos</button></p>
            <h2 className="subtitulo">Mundo {mundo.mundoId}</h2>
            <p className="vacio">
              Hora del servidor {horaDeAdmin(mundo.ahoraMs)}; el mundo avanzó hasta {horaDeAdmin(mundo.avanzadoHastaMs)} (atraso: {atrasoEnMinutos(mundo.ahoraMs, mundo.avanzadoHastaMs)} min).
            </p>
            <Secciones secciones={mundo.secciones} />
            <h3 className="subtitulo">Miembros</h3>
            <ul className="lista">
              {mundo.miembros.map((m) => (
                <li key={m.id}>
                  <button type="button" className="boton" disabled={trabajando} onClick={() => void verMiembro(mundo.mundoId, m.id)}>
                    {m.nombre}{m.puesto ? ` (${m.puesto})` : ''}
                  </button>
                  <ul>{renglonesDelMiembro(m).map((r, i) => <li key={i} className="vacio">{r}</li>)}</ul>
                </li>
              ))}
            </ul>
            <section className="bloque">
              <h3 className="subtitulo">Eliminar este mundo</h3>
              <p className="vacio">Borra el mundo completo y lo que el proveedor guarda de sus miembros. No se puede deshacer. Para confirmar, escribí el id del mundo: {mundo.mundoId}</p>
              <input className="campo" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="id del mundo" aria-label="Confirmación: id del mundo" />
              <p>
                <button type="button" className="boton" disabled={trabajando || confirmar !== mundo.mundoId} onClick={() => void eliminar(mundo.mundoId)}>
                  Eliminar el mundo definitivamente
                </button>
              </p>
            </section>
          </>
        )}

        {mundo && miembro && (
          <>
            <p><button type="button" className="boton" onClick={() => setMiembro(null)}>Volver al mundo</button></p>
            <h2 className="subtitulo">{miembro.nombre} ({miembro.personaId})</h2>
            <Secciones secciones={miembro.secciones} />
          </>
        )}
      </main>
    </div>
  );
}
