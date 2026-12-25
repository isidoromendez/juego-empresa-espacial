import type { RespuestaAdmin } from '@light-delay/modelo';
import { useState } from 'react';
import { consultar } from './administracion.js';
import { atrasoEnMinutos, horaDeAdmin, renglonesDelMiembro } from './administracionVista.js';

type Mundos = Extract<RespuestaAdmin, { tipo: 'mundos' }>;
type Miembros = Extract<RespuestaAdmin, { tipo: 'miembros' }>;

/** Solo lectura y solo para administradores (el servidor lo niega al resto). Se muestra con `?admin=1`. Idea 10, primera rebanada. */
export function Administracion() {
  const [mundos, setMundos] = useState<Mundos | null>(null);
  const [miembros, setMiembros] = useState<Miembros | null>(null);
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);

  async function pedir<T extends RespuestaAdmin>(consulta: Parameters<typeof consultar>[0], poner: (r: T) => void) {
    setTrabajando(true);
    setEstado('Consultando…');
    try {
      poner((await consultar(consulta)) as T);
      setEstado('');
    } catch (e) {
      const { code } = e as { code?: string };
      setEstado(code === 'functions/permission-denied' ? 'Esta cuenta no es de administración.' : 'No se pudo consultar.');
    } finally {
      setTrabajando(false);
    }
  }

  return (
    <section className="bloque" aria-label="Administración">
      <h3 className="subtitulo">Administración (solo lectura)</h3>
      <p>
        <button type="button" className="boton" disabled={trabajando} onClick={() => void pedir<Mundos>({ tipo: 'mundos' }, (r) => { setMundos(r); setMiembros(null); })}>
          Ver mundos
        </button>
      </p>
      {estado && <p className="vacio">{estado}</p>}
      {mundos && !miembros && (
        <ul className="lista">
          {mundos.mundos.map((m) => (
            <li key={m.mundoId}>
              <button type="button" className="boton" disabled={trabajando} onClick={() => void pedir<Miembros>({ tipo: 'miembros', mundoId: m.mundoId }, setMiembros)}>
                {m.mundoId}
              </button>{' '}
              <span className="vacio">{m.ultimaAperturaMs ? `abierto el ${horaDeAdmin(m.ultimaAperturaMs)}` : 'sin aperturas'}</span>
            </li>
          ))}
        </ul>
      )}
      {miembros && (
        <>
          <p>
            <button type="button" className="boton" onClick={() => setMiembros(null)}>Volver a los mundos</button>
          </p>
          <p className="vacio">
            Mundo {miembros.mundoId}. Hora del servidor {horaDeAdmin(miembros.ahoraMs)}; el mundo avanzó hasta {horaDeAdmin(miembros.avanzadoHastaMs)} (atraso: {atrasoEnMinutos(miembros.ahoraMs, miembros.avanzadoHastaMs)} min).
          </p>
          <ul className="lista">
            {miembros.miembros.map((m) => (
              <li key={m.id}>
                <strong>{m.nombre}</strong> {m.puesto ? `(${m.puesto}, ${m.id})` : `(${m.id})`}
                <ul>
                  {renglonesDelMiembro(m).map((r, i) => (
                    <li key={i} className="vacio">{r}</li>
                  ))}
                </ul>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
