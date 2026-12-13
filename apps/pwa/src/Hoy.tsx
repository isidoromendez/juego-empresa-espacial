import { EMPRESA_DEL_JUGADOR, mundoDe, textoFechaJuego } from '@light-delay/modelo';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { db } from './firebase.js';
import { mesesDeCajaVista, textoCreditos, textoMeses } from './mapa.js';
import { Decisiones } from './Panel.js';
import type { PestanaId } from './pestanas.js';

interface Parte {
  caja: number | null;
  gastoMensual: number;
  enViaje: number;
  pedidosAbiertos: number;
}

const textoHoraTierra = (ms: number): string =>
  new Date(ms).toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

/** Hoy (PR 7.1): el parte de la jornada y las decisiones por urgencia; lo demás está a un toque. */
export function Hoy({ uid, irA }: { uid: string; irA: (p: PestanaId) => void }) {
  const [parte, setParte] = useState<Parte>({ caja: null, gastoMensual: 0, enViaje: 0, pedidosAbiertos: 0 });
  const [ahora, setAhora] = useState(Date.now());

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    const cambiar = (c: Partial<Parte>) => setParte((p) => ({ ...p, ...c }));
    const bajas = [
      onSnapshot(doc(db, `${base}/privado/finanzas`), (d) => cambiar(d.exists() ? { caja: Number(d.get('caja')), gastoMensual: Number(d.get('gastoMensual')) } : { caja: null }), () => undefined),
      onSnapshot(collection(db, `${base}/activos`), (q) => cambiar({ enViaje: q.docs.filter((d) => d.get('estado') === 'en-viaje').length }), () => undefined),
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) => cambiar({ pedidosAbiertos: q.docs.filter((d) => d.get('estado') === 'abierto' && Number(d.get('venceMs')) > Date.now()).length }),
        () => undefined,
      ),
    ];
    const reloj = setInterval(() => setAhora(Date.now()), 30_000);
    return () => {
      bajas.forEach((b) => b());
      clearInterval(reloj);
    };
  }, [uid]);

  const meses = parte.caja === null ? null : mesesDeCajaVista(parte.caja, parte.gastoMensual);
  return (
    <>
      <section className="bloque" aria-label="Parte">
        <h3 className="subtitulo">Parte de la jornada</h3>
        <p className="vacio">
          {textoHoraTierra(ahora)} (hora Tierra) · {textoFechaJuego(ahora)}
        </p>
        <ul className="lista">
          <li>Caja: {parte.caja === null ? 'sin datos' : `${textoCreditos(parte.caja)} · alcanza para ${textoMeses(meses)}`}</li>
          <li>{parte.enViaje === 0 ? 'Ninguna nave en viaje.' : `${parte.enViaje} nave${parte.enViaje === 1 ? '' : 's'} en viaje.`}</li>
          <li>
            {parte.pedidosAbiertos === 0 ? 'No hay pedidos abiertos.' : `${parte.pedidosAbiertos} pedido${parte.pedidosAbiertos === 1 ? '' : 's'} esperando tu respuesta.`}
          </li>
        </ul>
        <div className="formulario">
          <button type="button" className="boton" onClick={() => irA('operaciones')}>Ir a Operaciones</button>
          <button type="button" className="boton" onClick={() => irA('canales')}>Ir a Canales</button>
        </div>
      </section>
      <Decisiones uid={uid} ahora={ahora} />
    </>
  );
}
