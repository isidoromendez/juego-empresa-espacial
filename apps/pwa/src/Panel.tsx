import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { collection, doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { ejecutar } from './api.js';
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

interface Trabajo {
  id: string;
  cliente: string;
  carga: string;
  kg: number;
  pago: number;
  venceMs: number;
  estado: string;
  activoId: string | null;
  pilotoId: string | null;
  llegadaMs: number | null;
}
interface Piloto {
  id: string;
  nombre: string;
}

const textoHoras = (ms: number): string => {
  const h = Math.max(0, Math.round(ms / 3_600_000));
  return h >= 48 ? `${Math.round(h / 24)} días` : `${h} h`;
};

/** Pedidos de clientes (PR 6.1): se aceptan eligiendo una nave en la Tierra y un piloto libre. */
function Pedidos({ uid, naves, ahora }: { uid: string; naves: Nave[]; ahora: number }) {
  const [trabajos, setTrabajos] = useState<Trabajo[]>([]);
  const [pilotos, setPilotos] = useState<Piloto[]>([]);
  const [eligiendo, setEligiendo] = useState<string | null>(null);
  const [nave, setNave] = useState('');
  const [piloto, setPiloto] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
        (q) => setPilotos(q.docs.filter((d) => d.get('puesto') === 'Piloto').map((d) => ({ id: d.id, nombre: String(d.get('nombre')) }))),
        () => setPilotos([]),
      ),
    ];
    return () => bajas.forEach((b) => b());
  }, [base]);

  const abiertos = trabajos.filter((t) => t.estado === 'abierto' && t.venceMs > ahora);
  const enCurso = trabajos.filter((t) => t.estado === 'en-curso');
  const naveLibres = naves.filter((n) => n.lugar === 'tierra');
  const ocupados = new Set(enCurso.map((t) => t.pilotoId));
  const libres = pilotos.filter((p) => !ocupados.has(p.id));

  async function aceptar(pedidoId: string) {
    setEnviando(true);
    setError(null);
    try {
      await ejecutar({ tipo: 'aceptarPedido', pedidoId, activoId: nave, pilotoId: piloto });
      setEligiendo(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo aceptar el pedido.');
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="bloque" aria-label="Pedidos">
      <h3 className="subtitulo">Pedidos abiertos</h3>
      {abiertos.length === 0 && <p className="vacio">Ninguno por ahora. Los clientes escriben cada tanto.</p>}
      <ul className="lista">
        {abiertos.map((t) => (
          <li key={t.id} className="pedido">
            <div>
              <strong>{t.carga}</strong> <span className="vacio">· {t.kg} kg a la Luna</span>
            </div>
            <div className="vacio">
              {t.cliente} · paga {textoCreditos(t.pago)} · vence en {textoHoras(t.venceMs - ahora)}
            </div>
            {eligiendo === t.id ? (
              <div className="formulario">
                {naveLibres.length === 0 || libres.length === 0 ? (
                  <p className="vacio">{naveLibres.length === 0 ? 'No hay ninguna nave libre en la Tierra.' : 'No hay ningún piloto libre.'}</p>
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
                    <label className="campo">
                      <span className="etiqueta">Piloto</span>
                      <select className="entrada" value={piloto} onChange={(e) => setPiloto(e.target.value)}>
                        <option value="">Elegí un piloto</option>
                        {libres.map((p) => (
                          <option key={p.id} value={p.id}>{p.nombre}</option>
                        ))}
                      </select>
                    </label>
                    <button type="button" className="boton" disabled={enviando || !nave || !piloto} onClick={() => void aceptar(t.id)}>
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
        ))}
      </ul>
      {error && <p role="alert" className="error">{error}</p>}
      {enCurso.length > 0 && (
        <>
          <h3 className="subtitulo">En curso</h3>
          <ul className="lista">
            {enCurso.map((t) => (
              <li key={t.id} className="pedido">
                {t.carga} · {t.kg} kg <span className="vacio">· llega en {t.llegadaMs ? textoHoras(t.llegadaMs - ahora) : '?'} · {textoCreditos(t.pago)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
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

      <Pedidos uid={uid} naves={naves} ahora={ahora} />

      <section className="bloque" aria-label="Meta">
        <h3 className="subtitulo">Meta actual</h3>
        <p className="vacio">Todavía no hay una meta fijada.</p>
      </section>
    </>
  );
}
