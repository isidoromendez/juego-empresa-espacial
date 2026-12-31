import type { RespuestaAdmin, SeccionAdmin } from '@light-delay/modelo';
import { useState } from 'react';
import { consultar } from './administracion.js';
import { AdelantarReloj } from './AdelantarReloj.js';
import { ForzarImprevisto } from './ForzarImprevisto.js';
import { atrasoEnMinutos, horaDeAdmin, renglonesDelMiembro } from './administracionVista.js';

type Mundos = Extract<RespuestaAdmin, { tipo: 'mundos' }>;
type Mundo = Extract<RespuestaAdmin, { tipo: 'mundo' }>;
type Miembro = Extract<RespuestaAdmin, { tipo: 'miembro' }>;
type Detalle = Extract<RespuestaAdmin, { tipo: 'detalle' }>;
type Plataforma = Extract<RespuestaAdmin, { tipo: 'plataforma' }>;

function Secciones({ secciones }: { secciones: readonly SeccionAdmin[] }) {
  return (
    <>
      {secciones.map((s, i) => (
        <section key={i} className="adm-tarjeta">
          <h3 className="adm-titulo">{s.titulo}</h3>
          {s.filas.map((f, j) => (
            <div key={j} className="adm-fila">
              {f.etiqueta && <strong className="adm-etiqueta">{f.etiqueta}</strong>}
              <pre className="adm-valor">{f.valor}</pre>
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
  const [detalle, setDetalle] = useState<Detalle | null>(null);
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [confirmar, setConfirmar] = useState('');
  const [valorPerilla, setValorPerilla] = useState('');
  const [plataforma, setPlataforma] = useState<Plataforma | null>(null);
  const [confirmaDetener, setConfirmaDetener] = useState('');
  const [clave, setClave] = useState('');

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
    if (r?.tipo === 'mundos') { setMundos(r); setMundo(null); setMiembro(null); setDetalle(null); }
  };
  const verMundo = async (mundoId: string) => {
    const r = await pedir({ tipo: 'mundo', mundoId });
    if (r?.tipo === 'mundo') { setMundo(r); setMiembro(null); setDetalle(null); setConfirmar(''); }
  };
  const verMiembro = async (mundoId: string, personaId: string) => {
    const r = await pedir({ tipo: 'miembro', mundoId, personaId });
    if (r?.tipo === 'miembro') setMiembro(r);
  };
  const verDetalle = async (mundoId: string) => {
    const r = await pedir({ tipo: 'detalle', mundoId });
    if (r?.tipo === 'detalle') setDetalle(r);
  };
  const perilla = async (mundoId: string, p: Extract<Parameters<typeof consultar>[0], { tipo: 'perilla' }>['perilla']) => {
    const r = await pedir({ tipo: 'perilla', mundoId, perilla: p });
    if (r?.tipo === 'perilla-aplicada') {
      await verMundo(mundoId);
      setEstado(r.resultado);
    }
  };
  const eliminar = async (mundoId: string) => {
    const r = await pedir({ tipo: 'eliminar-mundo', mundoId, confirmacion: confirmar });
    if (r?.tipo === 'mundo-eliminado') {
      setMundo(null); setMiembro(null); setDetalle(null); setConfirmar('');
      await verMundos();
      setEstado(`Mundo ${mundoId} eliminado.`);
    }
  };

  const verPlataforma = async (consulta: Extract<Parameters<typeof consultar>[0], { tipo: 'plataforma' | 'plataforma-detener' | 'plataforma-reanudar' }> = { tipo: 'plataforma' }) => {
    const r = await pedir(consulta);
    setClave('');
    setConfirmaDetener('');
    if (r?.tipo === 'plataforma') setPlataforma(r);
  };

  const correoDe = (id: string): string | undefined => mundos?.mundos.find((m) => m.mundoId === id)?.correo;

  return (
    <div className="consola">
      <main className="contenido adm">
        <header className="adm-cabecera">
          <h1 className="titulo">Administración</h1>
          <a className="boton boton-chico" href="#" onClick={() => { location.hash = ''; }}>Al juego</a>
        </header>
        {estado && <p className="adm-estado" role="status">{estado}</p>}

        {!mundo && (
          <>
            <section className="adm-tarjeta adm-peligro" aria-label="Plataforma">
              <h3 className="adm-titulo">Plataforma: detener y reanudar</h3>
              <p className="vacio">Detenida, no corre ningún mundo (ni el segundo plano, ni los comandos, ni la IA) y el tiempo de los mundos queda congelado: al reanudar siguen donde estaban. Reanudar pide doble llave: un ingreso de hace menos de 5 minutos y la clave de reanudación.</p>
              {plataforma && <Secciones secciones={plataforma.secciones} />}
              <div className="adm-botones">
                <button type="button" className="boton boton-chico" disabled={trabajando} onClick={() => void verPlataforma()}>{plataforma ? 'Actualizar estado' : 'Ver estado'}</button>
              </div>
              {plataforma?.estado === 'activa' && (
                <>
                  <input className="adm-campo" value={confirmaDetener} onChange={(e) => setConfirmaDetener(e.target.value)} placeholder="Escribí DETENER para confirmar" aria-label="Confirmación para detener" />
                  <div className="adm-botones">
                    <button type="button" className="boton boton-chico" disabled={trabajando || confirmaDetener !== 'DETENER'} onClick={() => void verPlataforma({ tipo: 'plataforma-detener' })}>Detener la plataforma</button>
                  </div>
                </>
              )}
              {plataforma?.estado === 'detenida' && (
                <>
                  <input className="adm-campo" type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} placeholder="Clave de reanudación" aria-label="Clave de reanudación" />
                  <div className="adm-botones">
                    <button type="button" className="boton boton-chico" disabled={trabajando || clave === ''} onClick={() => void verPlataforma({ tipo: 'plataforma-reanudar', clave })}>Reanudar la plataforma</button>
                  </div>
                </>
              )}
            </section>
            <details className="adm-herramientas">
              <summary>Herramientas de prueba: reloj e imprevistos</summary>
              <AdelantarReloj />
              <ForzarImprevisto />
            </details>
            <div className="adm-barra">
              <h2 className="subtitulo">Mundos{mundos ? ` (${mundos.mundos.length})` : ''}</h2>
              <button type="button" className="boton boton-chico" disabled={trabajando} onClick={() => void verMundos()}>
                {mundos ? 'Actualizar' : 'Ver mundos'}
              </button>
            </div>
          </>
        )}

        {mundos && !mundo && (
          <ul className="adm-lista">
            {mundos.mundos.length === 0 && <li className="vacio">No hay mundos.</li>}
            {mundos.mundos.map((m) => (
              <li key={m.mundoId}>
                <button type="button" className="adm-mundo" disabled={trabajando} onClick={() => void verMundo(m.mundoId)}>
                  <strong className="adm-mundo-mail">{m.correo ?? 'Dueño sin mail conocido'}</strong>
                  <span className="adm-mundo-id">{m.mundoId}</span>
                  <span className="vacio">{m.ultimaAperturaMs ? `Abierto el ${horaDeAdmin(m.ultimaAperturaMs)}` : 'Sin aperturas'}</span>
                </button>
              </li>
            ))}
          </ul>
        )}

        {mundo && detalle && !miembro && (
          <>
            <nav className="adm-migas"><button type="button" className="boton boton-chico" onClick={() => setDetalle(null)}>‹ Mundo</button></nav>
            <h2 className="subtitulo">Todos los detalles del mundo</h2>
            <p className="adm-mundo-id">{detalle.mundoId}</p>
            <Secciones secciones={detalle.secciones} />
          </>
        )}

        {mundo && !detalle && !miembro && (
          <>
            <nav className="adm-migas"><button type="button" className="boton boton-chico" onClick={() => setMundo(null)}>‹ Mundos</button></nav>
            <h2 className="subtitulo adm-mail">{correoDe(mundo.mundoId) ?? 'Mundo'}</h2>
            <p className="adm-mundo-id">{mundo.mundoId}</p>
            <p className="vacio">
              Servidor: {horaDeAdmin(mundo.ahoraMs)} · Mundo avanzado hasta: {horaDeAdmin(mundo.avanzadoHastaMs)} (atraso de {atrasoEnMinutos(mundo.ahoraMs, mundo.avanzadoHastaMs)} min)
            </p>
            <div className="adm-botones">
              <button type="button" className="boton boton-chico" disabled={trabajando} onClick={() => void verDetalle(mundo.mundoId)}>Ver todos los detalles del mundo</button>
            </div>
            <h3 className="adm-seccion">Miembros</h3>
            <ul className="adm-lista">
              {mundo.miembros.map((m) => (
                <li key={m.id} className="adm-tarjeta">
                  <button type="button" className="adm-miembro" disabled={trabajando} onClick={() => void verMiembro(mundo.mundoId, m.id)}>
                    <strong>{m.nombre}</strong>{m.puesto && <span className="vacio"> · {m.puesto}</span>}<span className="adm-flecha" aria-hidden="true">›</span>
                  </button>
                  <ul className="adm-pendientes">{renglonesDelMiembro(m).map((r, i) => <li key={i} className="vacio">{r.trim()}</li>)}</ul>
                </li>
              ))}
            </ul>
            <h3 className="adm-seccion">Estado del mundo</h3>
            <Secciones secciones={mundo.secciones} />
            <h3 className="adm-seccion">Acciones</h3>
            <section className="adm-tarjeta" aria-label="Perillas de la economía">
              <h3 className="adm-titulo">Perillas de la economía</h3>
              <p className="vacio">Único mecanismo de ajuste: no hay reglas automáticas. El gasto y el consumo mueven plata (el total se conserva); la tasa rige para los préstamos nuevos.</p>
              <input className="adm-campo" type="number" inputMode="decimal" value={valorPerilla} onChange={(e) => setValorPerilla(e.target.value)} placeholder="Monto en créditos o tasa mensual en % (ej. 1.5)" aria-label="Valor de la perilla" />
              <div className="adm-botones">
                <button type="button" className="boton boton-chico" disabled={trabajando || !valorPerilla} onClick={() => void perilla(mundo.mundoId, { tipo: 'gasto-publico', monto: Math.round(Number(valorPerilla)) })}>Gasto del gobierno</button>
                <button type="button" className="boton boton-chico" disabled={trabajando || !valorPerilla} onClick={() => void perilla(mundo.mundoId, { tipo: 'consumo-final', monto: Math.round(Number(valorPerilla)) })}>Consumo final</button>
                <button type="button" className="boton boton-chico" disabled={trabajando || !valorPerilla} onClick={() => void perilla(mundo.mundoId, { tipo: 'tasa-del-banco', tasaMensual: Number(valorPerilla) / 100 })}>Tasa del banco (%)</button>
              </div>
            </section>
            <section className="adm-tarjeta adm-peligro">
              <h3 className="adm-titulo">Eliminar este mundo</h3>
              <p className="vacio">Borra el mundo completo y lo que el proveedor guarda de sus miembros. No se puede deshacer. Para confirmar, escribí el id del mundo: {mundo.mundoId}</p>
              <input className="adm-campo" value={confirmar} onChange={(e) => setConfirmar(e.target.value)} placeholder="Id del mundo" aria-label="Confirmación: id del mundo" />
              <div className="adm-botones">
                <button type="button" className="boton boton-chico" disabled={trabajando || confirmar !== mundo.mundoId} onClick={() => void eliminar(mundo.mundoId)}>
                  Eliminar el mundo definitivamente
                </button>
              </div>
            </section>
          </>
        )}

        {mundo && miembro && (
          <>
            <nav className="adm-migas"><button type="button" className="boton boton-chico" onClick={() => setMiembro(null)}>‹ Mundo</button></nav>
            <h2 className="subtitulo">{miembro.nombre}</h2>
            <p className="adm-mundo-id">{miembro.personaId}</p>
            <Secciones secciones={miembro.secciones} />
          </>
        )}
      </main>
    </div>
  );
}
