import { EMPRESA_DEL_JUGADOR, mundoDe, textoFechaJuego } from '@light-delay/modelo';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ahoraDelMundo, useDesfaseDelMundo } from './relojDelMundo.js';
import { RecordatorioDeAvisos } from './Avisos.js';
import { ejecutar } from './api.js';
import { db } from './firebase.js';
import { mesesDeCajaVista, textoCreditos, textoMeses } from './mapa.js';
import { Decisiones } from './Panel.js';
import { ETIQUETA_DE_PRIORIDAD, type NovedadDelEquipo, haceCuanto, leerNovedad, ordenarNovedades } from './partes.js';
import type { PestanaId } from './pestanas.js';

interface Parte {
  caja: number | null;
  gastoMensual: number;
  enViaje: number;
  pedidosAbiertos: number;
}

const textoHoraTierra = (ms: number): string =>
  new Date(ms).toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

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
function PrimerosPasos({ uid, irA }: { uid: string; irA: (p: PestanaId) => void }) {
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

/** Lo que resolvió, consulta o te cuenta tu equipo (los partes de los miembros). Lo informativo no suena: se lee acá. */
function NovedadesDelEquipo({ uid, ahora }: { uid: string; ahora: number }) {
  const [novedades, setNovedades] = useState<readonly NovedadDelEquipo[]>([]);

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    return onSnapshot(
      query(collection(db, `${base}/partes`), orderBy('enMs', 'desc'), limit(12)),
      (q) => setNovedades(ordenarNovedades(q.docs.flatMap((d) => leerNovedad(d.id, d.data()) ?? []))),
      () => undefined,
    );
  }, [uid]);

  if (novedades.length === 0) return null;
  return (
    <section className="bloque" aria-label="Novedades de tu equipo">
      <h3 className="subtitulo">Tu equipo</h3>
      <ul className="lista">
        {novedades.map((n) => (
          <li key={n.id}>
            <span className="etiqueta">
              {ETIQUETA_DE_PRIORIDAD[n.prioridad]}
              {n.nombre ? ` · ${n.nombre}` : ''} · {haceCuanto(n.enMs, ahora)}
            </span>
            <br />
            {n.texto}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Hoy (PR 7.1): el parte de la jornada y las decisiones por urgencia; lo demás está a un toque. */
export function Hoy({ uid, irA, abrirAjustes }: { uid: string; irA: (p: PestanaId) => void; abrirAjustes: () => void }) {
  const [parte, setParte] = useState<Parte>({ caja: null, gastoMensual: 0, enViaje: 0, pedidosAbiertos: 0 });
  const [ahora, setAhora] = useState(ahoraDelMundo());
  const desfaseDelMundo = useDesfaseDelMundo();
  useEffect(() => setAhora(ahoraDelMundo()), [desfaseDelMundo]);

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    const cambiar = (c: Partial<Parte>) => setParte((p) => ({ ...p, ...c }));
    const bajas = [
      onSnapshot(doc(db, `${base}/privado/finanzas`), (d) => cambiar(d.exists() ? { caja: Number(d.get('caja')), gastoMensual: Number(d.get('gastoMensual')) } : { caja: null }), () => undefined),
      onSnapshot(collection(db, `${base}/activos`), (q) => cambiar({ enViaje: q.docs.filter((d) => d.get('estado') === 'en-viaje').length }), () => undefined),
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) => cambiar({ pedidosAbiertos: q.docs.filter((d) => d.get('estado') === 'abierto' && Number(d.get('venceMs')) > ahoraDelMundo()).length }),
        () => undefined,
      ),
    ];
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 30_000);
    return () => {
      bajas.forEach((b) => b());
      clearInterval(reloj);
    };
  }, [uid]);

  const meses = parte.caja === null ? null : mesesDeCajaVista(parte.caja, parte.gastoMensual);
  return (
    <>
      <PrimerosPasos uid={uid} irA={irA} />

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
      <NovedadesDelEquipo uid={uid} ahora={ahora} />

      <RecordatorioDeAvisos uid={uid} irAAjustes={abrirAjustes} />
    </>
  );
}
