import { EMPRESA_DEL_JUGADOR, PlantillaDeRubro, mundoDe } from '@light-delay/modelo';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ahoraDelMundo, useDesfaseDelMundo } from './relojDelMundo.js';
import { ejecutar } from './api.js';
import { db } from './firebase.js';
import { type Lugar, MAPA, NOMBRE_DE_LUGAR, type TrayectoriaVista, mesesDeCajaVista, posicionEnMapa, progresoDelViaje, textoCreditos, textoMeses } from './mapa.js';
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

/** Pedidos de clientes (PR 6.1): se aceptan eligiendo una nave que esté en el origen y, si sale de la Tierra, un piloto libre. */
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
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const [nave, setNave] = useState('');
  const [piloto, setPiloto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
  const ocupados = new Set(enCurso.map((t) => t.pilotoId));
  const libres = pilotos.filter((p) => !ocupados.has(p.id));

  async function aceptar(pedidoId: string, conPiloto: boolean) {
    setEnviando(true);
    setError(null);
    try {
      await ejecutar({ tipo: 'aceptarPedido', pedidoId, activoId: nave, ...(conPiloto ? { pilotoId: piloto } : {}) });
      setEligiendo(null);
    } catch (e) {
      setError(textoDeError(e, enLinea(), 'No se pudo aceptar el pedido.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="bloque" aria-label="Pedidos">
      <h3 className="subtitulo">Pedidos abiertos</h3>
      {abiertos.length === 0 && <p className="vacio">Ninguno por ahora. Los clientes escriben cada tanto.</p>}
      <ul className="lista">
        {abiertos.map((t) => {
          // La nave tiene que estar en el origen. Desde la Luna el piloto es el que ya viene a bordo.
          const naveLibres = naves.filter((n) => n.lugar === t.origen);
          const pideElPiloto = t.origen === 'tierra';
          return (
          <li key={t.id} className="pedido">
            <div>
              <strong>{t.carga}</strong> <span className="vacio">· {t.kg} kg de {EN_EL_SITIO[t.origen]} a {EN_EL_SITIO[t.destino]}</span>
            </div>
            <div className="vacio">
              {t.cliente} · paga {textoCreditos(t.pago)} · vence en {textoHoras(t.venceMs - ahora)}
            </div>
            {eligiendo === t.id ? (
              <div className="formulario">
                {naveLibres.length === 0 || (pideElPiloto && libres.length === 0) ? (
                  <p className="vacio">{naveLibres.length === 0 ? `No hay ninguna nave libre en ${EN_EL_SITIO[t.origen]}.` : 'No hay ningún piloto libre.'}</p>
                ) : (
                  <>
                    <label className="campo">
                      <span className="etiqueta">Nave</span>
                      <select className="entrada" value={nave} onChange={(e) => setNave(e.target.value)}>
                        <option value="">Elegí una nave</option>
                        {naveLibres.map((n) => (
                          <option key={n.id} value={n.id}>{n.matricula} · {n.modelo}</option>
                        ))}
                      </select>
                    </label>
                    {pideElPiloto && (
                      <label className="campo">
                        <span className="etiqueta">Piloto</span>
                        <select className="entrada" value={piloto} onChange={(e) => setPiloto(e.target.value)}>
                          <option value="">Elegí un piloto</option>
                          {libres.map((p) => (
                            <option key={p.id} value={p.id}>{p.nombre}</option>
                          ))}
                        </select>
                      </label>
                    )}
                    <button type="button" className="boton" disabled={enviando || !nave || (pideElPiloto && !piloto)} onClick={() => void aceptar(t.id, pideElPiloto)}>
                      {enviando ? 'Enviando…' : 'Aceptar y despachar'}
                    </button>
                  </>
                )}
                <button type="button" className="boton" onClick={() => setEligiendo(null)}>Cancelar</button>
              </div>
            ) : (
              <button type="button" className="boton" onClick={() => { setEligiendo(t.id); setNave(naveLibres[0]?.id ?? ''); setPiloto(libres[0]?.id ?? ''); setError(null); }}>
                Aceptar…
              </button>
            )}
          </li>
          );
        })}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
      {enCurso.length > 0 && (
        <>
          <h3 className="subtitulo">En curso</h3>
          <ul className="lista">
            {enCurso.map((t) => (
              <li key={t.id} className="pedido">
                {detalle === t.id ? (
                  <DetalleDeOperacion t={t} naves={naves} pilotos={pilotos} ahora={ahora} cerrar={() => setDetalle(null)} />
                ) : (
                  <button type="button" className="boton" onClick={() => setDetalle(t.id)}>
                    {t.carga} · {t.kg} kg · llega en {t.llegadaMs ? textoHoras(t.llegadaMs - ahora) : '?'}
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

/** Vista general de Operaciones en vivo (PR 2.4): se actualiza sola con los listeners de Firestore. */
export function Panel({ uid }: { uid: string }) {
  const [empresa, setEmpresa] = useState<Empresa | null>(null);
  const [finanzas, setFinanzas] = useState<Finanzas | null>(null);
  const [naves, setNaves] = useState<Nave[]>([]);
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
    ];
    const reloj = setInterval(() => setAhora(ahoraDelMundo()), 30_000);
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
                <button type="button" className="boton" onClick={() => setNaveAbierta(n.id)}>
                  {n.matricula} <span className="vacio">{n.modelo} · {NOMBRE_DE_LUGAR[n.lugar]}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <PlantillaDelRubro uid={uid} />

      <Decisiones uid={uid} ahora={ahora} />

      <Pedidos uid={uid} naves={naves} ahora={ahora} />

      <section className="bloque" aria-label="Meta">
        <h3 className="subtitulo">Meta actual</h3>
        <p className="vacio">Todavía no hay una meta fijada.</p>
      </section>
    </>
  );
}
