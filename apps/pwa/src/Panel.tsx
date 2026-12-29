import { EMPRESA_DEL_JUGADOR, PlantillaDeRubro, mundoDe } from '@light-delay/modelo';
import { collection, doc, limit, onSnapshot, orderBy, query } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ahoraDelMundo, useDesfaseDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { db } from './firebase.js';
import { type Lugar, NOMBRE_DE_LUGAR, type TrayectoriaVista, mesesDeCajaVista, progresoDelViaje, textoCreditos, textoMeses } from './mapa.js';
import { ActividadDelEquipo, BarrasHorizontales, GraficoDeCaja, GraficoDeFlujo } from './Graficos.js';
import { type Actividad, agruparFlujos, contarHechos, estadoGeneral, leerActividad, tendenciaDeCaja } from './graficos.js';
import { RecordatorioDeAvisos } from './Avisos.js';
import { AvisoDeIA } from './AjustesDeIA.js';
import { PrimerosPasos } from './PrimerosPasos.js';
import type { PestanaId } from './pestanas.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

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

interface Trabajo {
  id: string;
  cliente: string;
  carga: string;
  kg: number;
  pago: number;
  origen: 'tierra' | 'luna';
  destino: 'tierra' | 'luna';
  venceMs: number;
  estado: string;
  activoId: string | null;
  pilotoId: string | null;
  llegadaMs: number | null;
}
interface Piloto {
  id: string;
  nombre: string;
  sueldo: number;
}

/** (propuesta) Impuesto automático del 10 % y costo del viaje: 6 días de alquiler de la nave y de sueldo del piloto. */
const IMPUESTO = 0.1;
const ALQUILER_NAVE_CHICA = 20_000;
const DIAS_DE_VIAJE = 6;

const textoCuenta = (ms: number): string => {
  const m = Math.max(0, Math.floor(ms / 60_000));
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return d > 0 ? `${d} d ${h} h` : `${h} h ${m % 60} min`;
};

interface OpcionVista {
  id: string;
  texto: string;
  costo: number;
  riesgo: number;
}
interface DecisionVista {
  id: string;
  titulo: string;
  texto: string;
  opciones: OpcionVista[];
  porDefecto: string;
  venceMs: number;
}

/** Decisiones pendientes (PR 6.4): cada opción muestra costo y riesgo; si vence el plazo rige la de por defecto. */
export function Decisiones({ uid, ahora }: { uid: string; ahora: number }) {
  const [decisiones, setDecisiones] = useState<DecisionVista[]>([]);
  const [enviando, setEnviando] = useState<string | null>(null);
  const [resultado, setResultado] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;

  useEffect(
    () =>
      onSnapshot(
        collection(db, `${base}/decisiones`),
        (q) =>
          setDecisiones(
            q.docs
              .filter((d) => d.get('estado') === 'abierta')
              .map((d) => ({
                id: d.id,
                titulo: String(d.get('titulo')),
                texto: String(d.get('texto')),
                opciones: d.get('opciones') as OpcionVista[],
                porDefecto: String(d.get('porDefecto')),
                venceMs: Number(d.get('venceMs')),
              }))
              .sort((a, b) => a.venceMs - b.venceMs), // la más urgente primero
          ),
        () => setDecisiones([]),
      ),
    [base],
  );

  async function elegir(decisionId: string, opcionId: string) {
    setEnviando(decisionId);
    setError(null);
    try {
      const r = await ejecutar({ tipo: 'decidir', decisionId, opcionId });
      if (r.tipo === 'decidido') setResultado(r.texto);
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No se pudo registrar la decisión.'));
    } finally {
      setEnviando(null);
    }
  }

  if (decisiones.length === 0 && !resultado) return null;
  return (
    <section className="bloque" aria-label="Decisiones">
      <h3 className="subtitulo">Decisiones pendientes</h3>
      {resultado && <p>{resultado}</p>}
      <ul className="lista">
        {decisiones.map((d) => (
          <li key={d.id} className="pedido">
            <strong>{d.titulo}</strong>
            <span className="vacio">{d.texto}</span>
            <span className="vacio">Plazo: {textoCuenta(d.venceMs - ahora)}. Si no respondés, se toma "{d.opciones.find((o) => o.id === d.porDefecto)?.texto}".</span>
            {d.opciones.map((o) => (
              <button key={o.id} type="button" className="boton" disabled={enviando !== null} onClick={() => void elegir(d.id, o.id)}>
                {o.texto} · costo {textoCreditos(o.costo)} · riesgo {Math.round(o.riesgo * 100)} %
              </button>
            ))}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
    </section>
  );
}

const SIGNIFICADO_DE_MATRICULA = (m: string): string => {
  const [registro, tipo, numero] = m.split('-');
  const tipos: Record<string, string> = { CG: 'carguero' };
  return `${registro}: registro de la flota. ${tipo}: ${tipos[tipo ?? ''] ?? 'tipo de nave'}. ${Number(numero)}: número de orden en el mundo; nunca se repite.`;
};

/** Página de la nave (PR 6.5): matrícula explicada, estado, viaje actual, contrato y mantenimiento. */
function PaginaDeNave({ uid, nave, ahora, cerrar }: { uid: string; nave: Nave; ahora: number; cerrar: () => void }) {
  const [explicar, setExplicar] = useState(false);
  const [viaje, setViaje] = useState<Trabajo | null>(null);
  const [piloto, setPiloto] = useState<string | null>(null);
  const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;

  useEffect(() => {
    const bajas = [
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) => {
          const d = q.docs.find((x) => x.get('estado') === 'en-curso' && x.get('activoId') === nave.id);
          setViaje(
            d
              ? {
                  id: d.id,
                  cliente: String(d.get('cliente')),
                  carga: String(d.get('carga')),
                  kg: Number(d.get('kg')),
                  origen: d.get('origen') === 'luna' ? ('luna' as const) : ('tierra' as const),
                  destino: d.get('destino') === 'tierra' ? ('tierra' as const) : ('luna' as const),
                  pago: Number(d.get('pago')),
                  venceMs: Number(d.get('venceMs')),
                  estado: 'en-curso',
                  activoId: nave.id,
                  pilotoId: (d.get('pilotoId') as string | null) ?? null,
                  llegadaMs: (d.get('llegadaMs') as number | null) ?? null,
                }
              : null,
          );
        },
        () => setViaje(null),
      ),
    ];
    return () => bajas.forEach((b) => b());
  }, [base, nave.id]);

  useEffect(() => {
    if (!viaje?.pilotoId) {
      setPiloto(null);
      return;
    }
    return onSnapshot(doc(db, `${base}/legajos/${viaje.pilotoId}`), (d) => setPiloto(d.exists() ? String(d.get('nombre')) : null), () => setPiloto(null));
  }, [base, viaje?.pilotoId]);

  return (
    <section className="bloque" aria-label="Nave">
      <h3 className="subtitulo">{nave.matricula}</h3>
      <button type="button" className="boton" onClick={() => setExplicar(!explicar)} aria-expanded={explicar}>
        ¿Qué significa la matrícula?
      </button>
      {explicar && <p className="vacio">{SIGNIFICADO_DE_MATRICULA(nave.matricula)}</p>}
      <ul className="lista">
        <li>Modelo: {nave.modelo}</li>
        <li>Ahora: {NOMBRE_DE_LUGAR[nave.lugar]}</li>
        <li>
          Misión: {viaje ? `${viaje.carga} · ${viaje.kg} kg para ${viaje.cliente}${piloto ? `, con ${piloto}` : ''}${viaje.llegadaMs ? ` · llega en ${textoCuenta(viaje.llegadaMs - ahora)}` : ''}` : 'sin misión, disponible'}
        </li>
        <li>Contrato: alquilada, {textoCreditos(ALQUILER_NAVE_CHICA)} por mes.</li>
        <li>Mantenimiento: sin novedades. El plan de mantenimiento todavía no está en el juego.</li>
      </ul>
      <button type="button" className="boton" onClick={cerrar}>Volver</button>
    </section>
  );
}

const textoHoras = (ms: number): string => {
  const h = Math.max(0, Math.round(ms / 3_600_000));
  return h >= 48 ? `${Math.round(h / 24)} días` : `${h} h`;
};

const EN_EL_SITIO = { tierra: 'la Tierra', luna: 'la Luna' } as const;

/** Pedidos de clientes: acá se miran; los acepta quien corresponda del equipo (el gerente, según lo que le pidas). */
function DetalleDeOperacion({ t, naves, pilotos, ahora, cerrar }: { t: Trabajo; naves: Nave[]; pilotos: Piloto[]; ahora: number; cerrar: () => void }) {
  const nave = naves.find((n) => n.id === t.activoId);
  const piloto = pilotos.find((p) => p.id === t.pilotoId);
  const progreso = nave ? progresoDelViaje(nave.trayectoria, ahora) : 0;
  const neto = Math.round(t.pago * (1 - IMPUESTO));
  const costo = Math.round(((ALQUILER_NAVE_CHICA + (piloto?.sueldo ?? 0)) * DIAS_DE_VIAJE) / 30);
  const margen = neto - costo;
  return (
    <div className="formulario" aria-label="Detalle de la operación">
      <strong>{t.carga}</strong>
      <span className="vacio">
        {t.kg} kg · {t.cliente} · {nave ? `${nave.matricula}` : 'nave'}{piloto ? ` · ${piloto.nombre}` : ''}
      </span>
      {nave?.lugar === 'transito' && t.llegadaMs ? (
        <>
          <progress max={1} value={progreso} aria-label="Progreso del viaje" />
          <span>{Math.round(progreso * 100)} % del viaje · llega en {textoCuenta(t.llegadaMs - ahora)}</span>
        </>
      ) : (
        <span>{t.llegadaMs && t.llegadaMs > ahora ? `Llega en ${textoCuenta(t.llegadaMs - ahora)}` : 'Ya llegó.'}</span>
      )}
      <span>Paga {textoCreditos(t.pago)} · neto {textoCreditos(neto)} (con el 10 % de impuesto)</span>
      <span>Costo estimado del viaje {textoCreditos(costo)} · margen {textoCreditos(margen)}</span>
      <button type="button" className="boton" onClick={cerrar}>Cerrar</button>
    </div>
  );
}

function Pedidos({ uid, naves, ahora }: { uid: string; naves: Nave[]; ahora: number }) {
  const [trabajos, setTrabajos] = useState<Trabajo[]>([]);
  const [pilotos, setPilotos] = useState<Piloto[]>([]);
  const [detalle, setDetalle] = useState<string | null>(null);
  const base = `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}`;

  useEffect(() => {
    const bajas = [
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) =>
          setTrabajos(
            q.docs.map((d) => ({
              id: d.id,
              cliente: String(d.get('cliente')),
              carga: String(d.get('carga')),
              kg: Number(d.get('kg')),
              origen: d.get('origen') === 'luna' ? ('luna' as const) : ('tierra' as const),
              destino: d.get('destino') === 'tierra' ? ('tierra' as const) : ('luna' as const),
              pago: Number(d.get('pago')),
              venceMs: Number(d.get('venceMs')),
              estado: String(d.get('estado')),
              activoId: (d.get('activoId') as string | null) ?? null,
              pilotoId: (d.get('pilotoId') as string | null) ?? null,
              llegadaMs: (d.get('llegadaMs') as number | null) ?? null,
            })),
          ),
        () => setTrabajos([]),
      ),
      onSnapshot(
        collection(db, `${base}/legajos`),
        (q) => setPilotos(q.docs.filter((d) => d.get('puesto') === 'Piloto').map((d) => ({ id: d.id, nombre: String(d.get('nombre')), sueldo: Number(d.get('sueldo')) }))),
        () => setPilotos([]),
      ),
    ];
    return () => bajas.forEach((b) => b());
  }, [base]);

  const abiertos = trabajos.filter((t) => t.estado === 'abierto' && t.venceMs > ahora);
  const enCurso = trabajos.filter((t) => t.estado === 'en-curso');

  return (
    <section className="bloque" aria-label="Pedidos">
      <h3 className="subtitulo">Pedidos abiertos</h3>
      {abiertos.length === 0 && <p className="vacio">Ninguno por ahora. Los clientes escriben cada tanto.</p>}
      <ul className="lista">
        {abiertos.map((t) => {
          return (
          <li key={t.id} className="pedido">
            <div>
              <strong>{t.carga}</strong> <span className="vacio">· {t.kg} kg de {EN_EL_SITIO[t.origen]} a {EN_EL_SITIO[t.destino]}</span>
            </div>
            <div className="vacio">
              {t.cliente} · paga {textoCreditos(t.pago)} · vence en {textoHoras(t.venceMs - ahora)}
            </div>
          </li>
          );
        })}
      </ul>
      {enCurso.length > 0 && (
        <>
          <h3 className="subtitulo">En curso</h3>
          <ul className="lista">
            {enCurso.map((t) => (
              <li key={t.id} className={detalle === t.id ? 'pedido' : undefined}>
                {detalle === t.id ? (
                  <DetalleDeOperacion t={t} naves={naves} pilotos={pilotos} ahora={ahora} cerrar={() => setDetalle(null)} />
                ) : (
                  <button type="button" className="tarjeta-boton" onClick={() => setDetalle(t.id)}>
                    <strong className="tarjeta-titulo">{t.carga}</strong>
                    <span className="vacio">{t.kg} kg · llega en {t.llegadaMs ? textoHoras(t.llegadaMs - ahora) : '?'}</span>
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const NOMBRE_DE_MODULO: Readonly<Record<string, string>> = {
  'mapa-orbital': 'Mapa orbital', trayectoria: 'Trayectoria', 'grilla-de-bahias': 'Grilla de bahías', diagnostico: 'Diagnóstico', produccion: 'Producción',
  inventario: 'Inventario', cartera: 'Cartera', telemetria: 'Telemetría', 'linea-de-tiempo': 'Línea de tiempo',
};

/** (propuesta, PR 8.3) Cómo se llama todo en el rubro y qué módulos usa Operaciones, según la plantilla que armó la IA. */
function PlantillaDelRubro({ uid }: { uid: string }) {
  const [p, setP] = useState<PlantillaDeRubro | null>(null);
  useEffect(() => onSnapshot(doc(db, `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/plantilla/actual`), (d) => {
    const r = d.exists() ? PlantillaDeRubro.safeParse(d.data()) : null;
    setP(r?.success ? r.data : null);
  }, () => setP(null)), [uid]);
  if (!p) return null;
  const quien = p.origen === 'ia' ? 'La armó la IA a partir de tu descripción.' : p.origen === 'manual' ? 'Es una de las plantillas hechas a mano.' : 'Es una plantilla genérica: la IA no pudo armarla.';
  return (
    <section className="bloque" aria-label="Plantilla del rubro">
      <h3 className="subtitulo">Tu rubro: {p.rubro}</h3>
      <p className="vacio">En tu empresa, {p.nombres.trabajos} y {p.nombres.activos}. Tipos: {p.tiposDeTrabajo.join(', ')}.</p>
      <p className="vacio">Módulos: {p.modulos.map((m) => NOMBRE_DE_MODULO[m] ?? m).join(' · ')}. {quien}</p>
    </section>
  );
}

/** Cuántas operaciones de actividad se leen para los gráficos (las más nuevas). */
const ACTIVIDAD_A_LEER = 600;

const NOMBRE_DE_ESTADO_DE_PEDIDO: Readonly<Record<string, string>> = { abierto: 'Abiertos', 'en-curso': 'En curso', entregado: 'Entregados', vencido: 'Vencidos' };

/** Lo que el dueño mira primero: cómo está la empresa, cómo viene y qué hizo cada uno. Todo en vivo con los listeners de Firestore. */
export function Panel({ uid, irA, abrirAjustes }: { uid: string; irA: (p: PestanaId) => void; abrirAjustes: () => void }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [finanzas, setFinanzas] = useState<Finanzas | null>(null);
  const [naves, setNaves] = useState<Nave[]>([]);
  const [actividad, setActividad] = useState<Actividad>({ cajas: [], flujos: [], hechos: [] });
  const [estadosDePedidos, setEstadosDePedidos] = useState<Record<string, number>>({});
  const [ahora, setAhora] = useState(ahoraDelMundo());
  const desfaseDelMundo = useDesfaseDelMundo();
  useEffect(() => setAhora(ahoraDelMundo()), [desfaseDelMundo]);
  const [naveAbierta, setNaveAbierta] = useState<string | null>(null);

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
      onSnapshot(query(collection(db, `${base}/actividad`), orderBy('enMs', 'desc'), limit(ACTIVIDAD_A_LEER)), (q) => setActividad(leerActividad(q.docs.map((d) => d.data()))), () => undefined),
      onSnapshot(
        collection(db, `${base}/trabajos`),
        (q) => {
          const cuenta: Record<string, number> = {};
          for (const d of q.docs) cuenta[String(d.get('estado'))] = (cuenta[String(d.get('estado'))] ?? 0) + 1;
          setEstadosDePedidos(cuenta);
        },
        () => undefined,
      ),
    ];
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 30_000);
    return () => {
      bajas.forEach((b) => b());
      clearInterval(reloj);
    };
  }, [uid]);

  if (!empresa) return <p className="vacio">Cargando…</p>;
  const meses = finanzas ? mesesDeCajaVista(finanzas.caja, finanzas.gastoMensual) : null;
  const tendencia = tendenciaDeCaja(actividad.cajas, finanzas?.caja ?? null, ahora);
  const estado = estadoGeneral(meses, tendencia);
  const flujo = agruparFlujos(actividad.flujos, ahora);
  const delEquipo = contarHechos(actividad.hechos);
  const textoTendencia =
    tendencia.tipo === 'sin-datos'
      ? 'Sin historia todavía'
      : tendencia.tipo === 'estable'
        ? 'Estable en el último mes'
        : `${tendencia.cambio > 0 ? '+' : '−'}${textoCreditos(Math.abs(tendencia.cambio))}${tendencia.porcentaje === null ? '' : ` (${tendencia.cambio > 0 ? '+' : '−'}${Math.abs(Math.round(tendencia.porcentaje))} %)`} en el último mes`;

  return (
    <>
      <AvisoDeIA uid={uid} abrirAjustes={abrirAjustes} />
      <PrimerosPasos uid={uid} irA={irA} />

      <header className="empresa-cabecera">
        <div>
          <p className="etiqueta">Rubro</p>
          <h2 className="empresa-nombre">{empresa.rubro}</h2>
        </div>
        <span className={`estado estado-${estado.nivel}`}>{estado.titulo}</span>
      </header>
      <p className="estado-detalle">{estado.detalle}</p>

      <section className="bloque" aria-label="Caja">
        <h3 className="subtitulo">Caja</h3>
        {finanzas ? (
          <div className="tarjetas">
            <div className="tarjeta">
              <span className="etiqueta">Caja</span>
              <span className="tarjeta-valor">{textoCreditos(finanzas.caja)}</span>
              <span className="tarjeta-nota vacio">{textoTendencia}</span>
            </div>
            <div className="tarjeta">
              <span className="etiqueta">Alcanza para</span>
              <span className={meses !== null && meses < 3 ? 'tarjeta-valor alerta' : 'tarjeta-valor'}>{textoMeses(meses)}</span>
              <span className="tarjeta-nota vacio">con el gasto actual</span>
            </div>
            <div className="tarjeta">
              <span className="etiqueta">Gasto mensual</span>
              <span className="tarjeta-valor">{textoCreditos(finanzas.gastoMensual)}</span>
              <span className="tarjeta-nota vacio">sueldos y alquileres</span>
            </div>
            <div className="tarjeta">
              <span className="etiqueta">Sueldos</span>
              <span className="tarjeta-valor">día {finanzas.diaPagoSueldos}</span>
              <span className="tarjeta-nota vacio">de cada mes</span>
            </div>
          </div>
        ) : (
          <p className="vacio">Sin datos de caja todavía.</p>
        )}
      </section>

      <section className="bloque" aria-label="Cómo va la empresa">
        <h3 className="subtitulo">Cómo va la empresa</h3>
        <h4 className="grafico-titulo">Caja en el tiempo</h4>
        <GraficoDeCaja serie={actividad.cajas} cajaActual={finanzas?.caja ?? null} ahoraMs={ahora} />
        <h4 className="grafico-titulo">Ingresos y gastos</h4>
        <GraficoDeFlujo cubetas={flujo.cubetas} paso={flujo.paso} />
        <h4 className="grafico-titulo">Pedidos por estado</h4>
        <BarrasHorizontales
          vacio="Todavía no hay pedidos."
          filas={Object.entries(NOMBRE_DE_ESTADO_DE_PEDIDO).map(([id, nombre]) => ({ nombre, valor: estadosDePedidos[id] ?? 0 }))}
        />
      </section>

      <section className="bloque" aria-label="Tu equipo en acción">
        <h3 className="subtitulo">Tu equipo en acción</h3>
        <p className="vacio nota-seccion">Cuántas operaciones hizo cada persona y cuáles, en los últimos 60 días.</p>
        <ActividadDelEquipo actividad={delEquipo} />
      </section>

      <Decisiones uid={uid} ahora={ahora} />

      {naves.find((n) => n.id === naveAbierta) && (
        <PaginaDeNave uid={uid} nave={naves.find((n) => n.id === naveAbierta)!} ahora={ahora} cerrar={() => setNaveAbierta(null)} />
      )}

      <section className="bloque" aria-label="Naves">
        <h3 className="subtitulo">Naves</h3>
        {naves.length === 0 ? (
          <p className="vacio">Sin naves.</p>
        ) : (
          <ul className="lista">
            {naves.map((n) => (
              <li key={n.id}>
                <button type="button" className="tarjeta-boton" onClick={() => setNaveAbierta(n.id)}>
                  <strong className="tarjeta-titulo">{n.matricula}</strong>
                  <span className="vacio">{n.modelo} · {NOMBRE_DE_LUGAR[n.lugar]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Pedidos uid={uid} naves={naves} ahora={ahora} />

      <PlantillaDelRubro uid={uid} />

      <RecordatorioDeAvisos uid={uid} irAAjustes={abrirAjustes} />
    </>
  );
}
