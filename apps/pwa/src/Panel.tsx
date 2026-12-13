import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase.js';
import { type Lugar, MAPA, NOMBRE_DE_LUGAR, type TrayectoriaVista, mesesDeCajaVista, posicionEnMapa, textoCreditos, textoMeses } from './mapa.js';

interface Empresa {
  nombre: string;
  rubro: string;
}
interface Finanzas {
  caja: number;
  gastoMensual: number;
  diaPagoSueldos: number;
}
interface Nave {
  id: string;
  matricula: string;
  modelo: string;
  lugar: Lugar;
  trayectoria: TrayectoriaVista | null;
}

/** Vista general de Operaciones en vivo (PR 2.4): se actualiza sola con los listeners de Firestore. */
export function Panel({ uid }: { uid: string }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [finanzas, setFinanzas] = useState<Finanzas | null>(null);
  const [naves, setNaves] = useState<Nave[]>([]);
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    const bajas = [
      onSnapshot(doc(db, base), (d) => setEmpresa(d.exists() ? { nombre: String(d.get('nombre')), rubro: String(d.get('rubro')) } : null)),
      onSnapshot(doc(db, `${base}/privado/finanzas`), (d) =>
        setFinanzas(
          d.exists()
            ? { caja: Number(d.get('caja')), gastoMensual: Number(d.get('gastoMensual')), diaPagoSueldos: Number(d.get('diaPagoSueldos')) }
            : null,
        ),
      ),
      onSnapshot(collection(db, `${base}/activos`), (q) =>
        setNaves(
          q.docs.map((d) => ({
            id: d.id,
            matricula: String(d.get('matricula')),
            modelo: String(d.get('modelo')),
            lugar: d.get('lugar') as Lugar,
            trayectoria: (d.get('trayectoria') as TrayectoriaVista | null) ?? null,
          })),
        ),
      ),
    ];
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    return () => {
      bajas.forEach((b) => b());
      clearInterval(reloj);
    };
  }, [uid]);

  if (!empresa) return <p className="vacio">Cargando…</p>;
  const meses = finanzas ? mesesDeCajaVista(finanzas.caja, finanzas.gastoMensual) : null;
  const alerta = meses !== null && meses < 1;

  return (
    <>
      <h2 className="subtitulo">{empresa.nombre}</h2>
      <p className="vacio">Rubro: {empresa.rubro}</p>

      <svg className="mapa" viewBox={`0 0 ${MAPA.ancho} ${MAPA.alto}`} role="img" aria-label="Mapa esquemático Tierra–Luna">
        <circle cx={MAPA.tierra.x} cy={MAPA.tierra.y} r={MAPA.orbitaTierra} className="mapa-orbita" />
        <circle cx={MAPA.luna.x} cy={MAPA.luna.y} r={MAPA.orbitaLuna} className="mapa-orbita" />
        <circle cx={MAPA.tierra.x} cy={MAPA.tierra.y} r={MAPA.tierra.r} className="mapa-cuerpo" />
        <circle cx={MAPA.luna.x} cy={MAPA.luna.y} r={MAPA.luna.r} className="mapa-cuerpo" />
        <text x={MAPA.tierra.x} y={MAPA.alto - 10} className="mapa-texto" textAnchor="middle">TIERRA</text>
        <text x={MAPA.luna.x} y={MAPA.alto - 10} className="mapa-texto" textAnchor="middle">LUNA</text>
        {naves.map((n) => {
          const p = posicionEnMapa(n.lugar, n.trayectoria, ahora);
          return (
            <g key={n.id}>
              <circle cx={p.x} cy={p.y} r={3.5} className="mapa-nave" />
              <text x={p.x} y={p.y - 7} className="mapa-texto" textAnchor="middle">{n.matricula}</text>
            </g>
          );
        })}
      </svg>

      <section className="bloque" aria-label="Empresa">
        <h3 className="subtitulo">Empresa</h3>
        {finanzas ? (
          <dl className="datos">
            <dt>Caja</dt>
            <dd>{textoCreditos(finanzas.caja)}</dd>
            <dt>Gasto mensual</dt>
            <dd>{textoCreditos(finanzas.gastoMensual)}</dd>
            <dt>Alcanza para</dt>
            <dd className={alerta ? 'alerta' : undefined}>{textoMeses(meses)}</dd>
            <dt>Sueldos</dt>
            <dd>el día {finanzas.diaPagoSueldos} de cada mes</dd>
          </dl>
        ) : (
          <p className="vacio">Sin datos de caja todavía.</p>
        )}
      </section>

      <section className="bloque" aria-label="Naves">
        <h3 className="subtitulo">Naves</h3>
        {naves.length === 0 ? (
          <p className="vacio">Sin naves.</p>
        ) : (
          <ul className="lista">
            {naves.map((n) => (
              <li key={n.id}>
                <span>{n.matricula}</span> <span className="vacio">{n.modelo} · {NOMBRE_DE_LUGAR[n.lugar]}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className="bloque" aria-label="Pedidos">
        <h3 className="subtitulo">Pedidos abiertos</h3>
        <p className="vacio">Ninguno todavía.</p>
      </section>

      <section className="bloque" aria-label="Meta">
        <h3 className="subtitulo">Meta actual</h3>
        <p className="vacio">Todavía no hay una meta fijada.</p>
      </section>
    </>
  );
}
