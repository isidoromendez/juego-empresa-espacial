import { EMPRESA_DEL_JUGADOR, mundoDe, textoFechaJuego } from '@light-delay/modelo';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { activarAvisos, estadoDeAvisos, renovarAvisos, type EstadoDeAvisos } from './avisos.js';
import { db } from './firebase.js';
import { mesesDeCajaVista, textoCreditos, textoMeses } from './mapa.js';
import { Decisiones } from './Panel.js';
import { ETIQUETA_DE_PRIORIDAD, type NovedadDelEquipo, haceCuanto, leerNovedad, ordenarNovedades } from './partes.js';
import type { PestanaId } from './pestanas.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';
import { Temas } from './Temas.js';

interface Parte {
  caja: number | null;
  gastoMensual: number;
  enViaje: number;
  pedidosAbiertos: number;
}

const textoHoraTierra = (ms: number): string =>
  new Date(ms).toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'America/Argentina/Buenos_Aires' });

const TEXTO_DE_AVISOS: Record<Exclude<EstadoDeAvisos, 'cargando' | 'por-activar' | 'activados'>, string> = {
  'sin-clave': 'Los avisos con la app cerrada todavía no están disponibles.',
  'instalar-en-iphone': 'En iPhone, para recibir avisos hay que instalar la app: en Safari tocá Compartir, después "Agregar a pantalla de inicio", y abrila desde ahí. Hace falta iOS 16.4 o más.',
  'no-soportado': 'Este navegador no permite avisos con la app cerrada.',
  bloqueado: 'Los avisos están bloqueados. Se habilitan desde los ajustes del navegador o del celular, en los permisos de este sitio.',
};

/** Avisos push (PR 7.2): lo importante que no viste, juntado en pocas notificaciones; de 23 a 8 no suenan, hay un tope de 5 por día y lo que sobra espera. */
function Avisos({ uid }: { uid: string }) {
  const [estado, setEstado] = useState<EstadoDeAvisos>('cargando');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void estadoDeAvisos().then(setEstado);
    void renovarAvisos(uid).catch(() => undefined);
  }, [uid]);

  async function activar() {
    setError(null);
    try {
      setEstado(await activarAvisos(uid));
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No se pudieron activar los avisos.'));
    }
  }

  if (estado === 'cargando') return null;
  return (
    <section className="bloque" aria-label="Avisos">
      <h3 className="subtitulo">Avisos</h3>
      {estado === 'activados' ? (
        <p className="vacio">Activados en este dispositivo. Te avisamos sólo de lo urgente, como una decisión nueva.</p>
      ) : estado === 'por-activar' ? (
        <>
          <p className="vacio">Recibí un aviso en el celular cuando haya novedades importantes (decisiones, mensajes, candidatos, pedidos), aunque la app esté cerrada. Si hay varias juntas, llegan en una sola notificación.</p>
          <button type="button" className="boton" onClick={() => void activar()}>Activar avisos</button>
        </>
      ) : (
        <p className="vacio">{TEXTO_DE_AVISOS[estado]}</p>
      )}
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

interface Avance {
  hayPiloto: boolean;
  avisoAbierto: boolean;
  candidatos: number;
  pedidosAbiertos: number;
  yaSalioUnEnvio: boolean;
}

/** Primeros pasos (PR 8.1): guía a quien todavía no mandó su primer envío, según lo que ya hizo. */
function PrimerosPasos({ uid, irA }: { uid: string; irA: (p: PestanaId) => void }) {
  const [a, setA] = useState<Avance | null>(null);

  useEffect(() => {
    const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;
    const cambiar = (c: Partial<Avance>) => setA((x) => ({ hayPiloto: false, avisoAbierto: false, candidatos: 0, pedidosAbiertos: 0, yaSalioUnEnvio: false, ...x, ...c }));
    const bajas = [
      onSnapshot(collection(db, `${base}/legajos`), (q) => cambiar({ hayPiloto: q.docs.some((d) => d.get('puesto') === 'Piloto') }), () => undefined),
      onSnapshot(collection(db, `${base}/avisos`), (q) => cambiar({ avisoAbierto: q.docs.some((d) => d.get('puesto') === 'Piloto' && d.get('estado') === 'abierto') }), () => undefined),
      onSnapshot(collection(db, `${base}/candidaturas`), (q) => cambiar({ candidatos: q.docs.filter((d) => d.get('puesto') === 'Piloto').length }), () => undefined),
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) =>
          cambiar({
            pedidosAbiertos: q.docs.filter((d) => d.get('estado') === 'abierto' && Number(d.get('venceMs')) > Date.now()).length,
            yaSalioUnEnvio: q.docs.some((d) => d.get('estado') === 'en-curso' || d.get('estado') === 'entregado'),
          }),
        () => undefined,
      ),
    ];
    return () => bajas.forEach((b) => b());
  }, [uid]);

  if (!a || a.yaSalioUnEnvio) return null;
  const paso = !a.hayPiloto
    ? a.candidatos > 0
      ? { texto: 'Ya llegaron candidatos a piloto. Pedile un informe a Marina Soler, tu jefa de RRHH, y contratá al que te cierre.', boton: 'Ir a Equipo', ir: 'equipo' as const }
      : a.avisoAbierto
        ? { texto: 'El aviso para piloto está publicado. Los candidatos llegan en unos minutos.', boton: null, ir: null }
        : { texto: 'Necesitás un piloto para tu primera nave. Publicá un aviso en Equipo.', boton: 'Ir a Equipo', ir: 'equipo' as const }
    : a.pedidosAbiertos > 0
      ? { texto: 'Ya tenés un piloto y un pedido esperando. Aceptalo en Operaciones y asignale la nave y el piloto.', boton: 'Ir a Operaciones', ir: 'operaciones' as const }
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
export function Hoy({ uid, irA, abrirDiagnostico }: { uid: string; irA: (p: PestanaId) => void; abrirDiagnostico: () => void }) {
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

      <Avisos uid={uid} />

      <Temas />

      <section className="bloque" aria-label="Más">
        <h3 className="subtitulo">Más</h3>
        <div className="formulario">
          <button type="button" className="boton" onClick={abrirDiagnostico}>Costo de IA y diagnóstico</button>
        </div>
      </section>
    </>
  );
}
