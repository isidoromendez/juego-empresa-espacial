import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { collection, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ahoraDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { db } from './firebase.js';
import type { PestanaId } from './pestanas.js';

/** El nombre con el que figura quien todavía no terminó de nacer en el motor de miembros (el mismo que usa el motor del mundo). */
const NOMBRE_PENDIENTE = 'Persona nueva';

interface Avance {
  /** Nombre de tu primer miembro (ayudante, asistente…), `null` si no está, o el pendiente si todavía no se presentó. */
  rrhh: string | null;
  hayPiloto: boolean;
  avisoAbierto: boolean;
  candidatos: number;
  pedidosAbiertos: number;
  yaSalioUnEnvio: boolean;
}

/** Primeros pasos (PR 8.1): guía a quien todavía no mandó su primer envío, según lo que ya hizo. */
export function PrimerosPasos({ uid, irA }: { uid: string; irA: (p: PestanaId) => void }) {
  const [a, setA] = useState<Avance | null>(null);
  const [reintentando, setReintentando] = useState(false);

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    const cambiar = (c: Partial<Avance>) => setA((x) => ({ rrhh: null, hayPiloto: false, avisoAbierto: false, candidatos: 0, pedidosAbiertos: 0, yaSalioUnEnvio: false, ...x, ...c }));
    const bajas = [
      onSnapshot(collection(db, `${base}/legajos`), (q) => cambiar({ hayPiloto: q.docs.some((d) => d.get('puesto') === 'Piloto'), rrhh: q.docs.find((d) => d.get('primero') === true)?.get('nombre') ?? null }), () => undefined),
      onSnapshot(collection(db, `${base}/avisos`), (q) => cambiar({ avisoAbierto: q.docs.some((d) => d.get('puesto') === 'Piloto' && d.get('estado') === 'abierto') }), () => undefined),
      onSnapshot(collection(db, `${base}/candidaturas`), (q) => cambiar({ candidatos: q.docs.filter((d) => d.get('puesto') === 'Piloto').length }), () => undefined),
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) =>
          cambiar({
            pedidosAbiertos: q.docs.filter((d) => d.get('estado') === 'abierto' && Number(d.get('venceMs')) > ahoraDelMundo()).length,
            yaSalioUnEnvio: q.docs.some((d) => d.get('estado') === 'en-curso' || d.get('estado') === 'entregado'),
          }),
        () => undefined,
      ),
    ];
    return () => bajas.forEach((b) => b());
  }, [uid]);

  if (!a || a.yaSalioUnEnvio) return null;
  if (a.rrhh === NOMBRE_PENDIENTE) {
    // El equipo recién nace: tu ayudante se presenta apenas el motor de miembros le da nombre e historia; si tarda, se reintenta con un toque.
    return (
      <section className="bloque" aria-label="Armando tu equipo">
        <h3 className="subtitulo">Armando tu equipo</h3>
        <p>Tu ayudante se está presentando. Es la primera persona de tu equipo y la que te ayuda a empezar.</p>
        <button
          type="button"
          className="boton"
          disabled={reintentando}
          onClick={() => {
            setReintentando(true);
            void ejecutar({ tipo: 'abrirSesion' }).catch(() => undefined).finally(() => setReintentando(false));
          }}
        >
          {reintentando ? 'Reintentando…' : 'Reintentar'}
        </button>
      </section>
    );
  }
  const rrhh = a.rrhh ?? 'tu ayudante';
  const paso = !a.hayPiloto
    ? a.candidatos > 0
      ? { texto: `Ya llegaron candidatos a piloto. Hablá con ${rrhh}: contale cuál te cierra y que lo contrate.`, boton: 'Ir a Equipo', ir: 'equipo' as const }
      : a.avisoAbierto
        ? { texto: 'El aviso para piloto está publicado. Los candidatos llegan en unos minutos.', boton: null, ir: null }
        : { texto: `Necesitás un piloto para tu primera nave. Pedile a ${rrhh} que lo busque: se habla con ella o con él desde Equipo.`, boton: 'Ir a Equipo', ir: 'equipo' as const }
    : a.pedidosAbiertos > 0
      ? { texto: 'Ya tenés un piloto y un pedido esperando. Pedile a quien corresponda del equipo que lo acepte: se habla desde Equipo.', boton: 'Ir a Equipo', ir: 'equipo' as const }
      : { texto: 'Ya tenés piloto. En un momento llega tu primer pedido.', boton: null, ir: null };
  return (
    <section className="bloque" aria-label="Primeros pasos">
      <h3 className="subtitulo">Primeros pasos</h3>
      <p>{paso.texto}</p>
      {paso.ir && paso.boton && (
        <button type="button" className="boton" onClick={() => irA(paso.ir)}>
          {paso.boton}
        </button>
      )}
    </section>
  );
}
