import { type ActividadDeMiembro, type Cubeta, type PuntoDeCaja, dibujarLinea, etiquetaDeHecho } from './graficos.js';
import { textoCreditos } from './mapa.js';

const A = 320;
const H = 120;
const M = 14;
const dia = (ms: number): string => new Date(ms).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' });
const corto = (n: number): string => (Math.abs(n) >= 1000 ? `${(n / 1000).toLocaleString('es-AR', { maximumFractionDigits: 1 })} k` : String(Math.round(n)));

/** La caja a lo largo del tiempo, hasta hoy. Con un solo punto se muestra el valor, sin línea. */
export function GraficoDeCaja({ serie, cajaActual, ahoraMs }: { serie: readonly PuntoDeCaja[]; cajaActual: number | null; ahoraMs: number }) {
  const completa = cajaActual === null ? serie : [...serie, { enMs: ahoraMs, caja: cajaActual }];
  if (completa.length < 2) return <p className="vacio">Todavía no hay historia: el gráfico aparece cuando la caja se mueva.</p>;
  const d = dibujarLinea(completa, ahoraMs, A, H, M);
  const linea = d.puntos.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const ultimo = d.puntos.at(-1)!;
  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${A} ${H + 14}`} role="img" aria-label={`Caja entre ${dia(completa[0]!.enMs)} y hoy: de ${textoCreditos(d.minimo)} a ${textoCreditos(d.maximo)}`}>
        <line x1={M} y1={M} x2={A - M} y2={M} className="grafico-guia" />
        <line x1={M} y1={H - M} x2={A - M} y2={H - M} className="grafico-guia" />
        <polyline points={linea} className="grafico-linea" fill="none" />
        <circle cx={ultimo.x} cy={ultimo.y} r={3} className="grafico-punto" />
        <text x={M} y={M - 3} className="grafico-texto">{corto(d.maximo)}</text>
        <text x={M} y={H - M + 10} className="grafico-texto">{corto(d.minimo)}</text>
        <text x={M} y={H + 10} className="grafico-texto">{dia(completa[0]!.enMs)}</text>
        <text x={A - M} y={H + 10} className="grafico-texto" textAnchor="end">hoy</text>
      </svg>
    </figure>
  );
}

/** Ingresos y gastos por día o por semana: dos barras por cubeta. */
export function GraficoDeFlujo({ cubetas, paso }: { cubetas: readonly Cubeta[]; paso: 'día' | 'semana' }) {
  const hay = cubetas.some((c) => c.ingresos > 0 || c.gastos > 0);
  if (!hay) return <p className="vacio">Todavía no hubo ingresos ni gastos para mostrar.</p>;
  const tope = Math.max(...cubetas.flatMap((c) => [c.ingresos, c.gastos]), 1);
  const ancho = (A - 2 * M) / cubetas.length;
  const alto = H - 2 * M;
  return (
    <figure className="grafico">
      <svg viewBox={`0 0 ${A} ${H + 14}`} role="img" aria-label={`Ingresos y gastos por ${paso}`}>
        <line x1={M} y1={H - M} x2={A - M} y2={H - M} className="grafico-guia" />
        <text x={M} y={M - 3} className="grafico-texto">{corto(tope)}</text>
        {cubetas.map((c, i) => {
          const x = M + i * ancho;
          const hi = (c.ingresos / tope) * alto;
          const hg = (c.gastos / tope) * alto;
          return (
            <g key={c.desdeMs}>
              <rect x={x + ancho * 0.12} y={H - M - hi} width={ancho * 0.36} height={hi} className="barra-ingreso" />
              <rect x={x + ancho * 0.5} y={H - M - hg} width={ancho * 0.36} height={hg} className="barra-gasto" />
              <text x={x + ancho / 2} y={H + 10} className="grafico-texto" textAnchor="middle">{dia(c.desdeMs)}</text>
            </g>
          );
        })}
      </svg>
      <figcaption className="leyenda">
        <span className="leyenda-item"><i className="muestra-ingreso" /> Ingresos</span>
        <span className="leyenda-item"><i className="muestra-gasto" /> Gastos</span>
        <span className="vacio">por {paso}</span>
      </figcaption>
    </figure>
  );
}

/** Barras horizontales con nombre, valor y proporción: sirve para los pedidos por estado y para lo que hizo cada miembro. */
export function BarrasHorizontales({ filas, vacio }: { filas: readonly { readonly nombre: string; readonly valor: number; readonly detalle?: string }[]; vacio: string }) {
  const tope = Math.max(...filas.map((f) => f.valor), 0);
  if (filas.length === 0 || tope === 0) return <p className="vacio">{vacio}</p>;
  return (
    <ul className="barras">
      {filas.map((f) => (
        <li key={f.nombre} className="barras-fila">
          <span className="barras-nombre">{f.nombre}</span>
          <span className="barras-pista" aria-hidden="true">
            <span className="barras-relleno" style={{ width: `${Math.max(4, (f.valor / tope) * 100)}%` }} />
          </span>
          <span className="barras-valor">{f.valor}</span>
          {f.detalle && <span className="barras-detalle vacio">{f.detalle}</span>}
        </li>
      ))}
    </ul>
  );
}

/** Lo que hizo cada miembro: cuántas cosas y de qué tipo. */
export function ActividadDelEquipo({ actividad }: { actividad: readonly ActividadDeMiembro[] }) {
  return (
    <BarrasHorizontales
      vacio="Todavía nadie del equipo hizo operaciones."
      filas={actividad.map((a) => ({ nombre: a.puesto ? `${a.nombre} · ${a.puesto}` : a.nombre, valor: a.total, detalle: a.porQue.map((x) => `${etiquetaDeHecho(x.que)} ×${x.veces}`).join(' · ') }))}
    />
  );
}
