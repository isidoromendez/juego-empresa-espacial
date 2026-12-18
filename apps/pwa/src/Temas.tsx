import { useState } from 'react';
import { TEMAS, aplicarTema, guardarTema, leerTema, type TemaId } from './temas.js';

const barra = () => document.querySelector('meta[name="theme-color"]');

/** Selector de tema (en Hoy › Más). Se recuerda en este dispositivo. */
export function Temas() {
  const [actual, setActual] = useState<TemaId>(() => leerTema(localStorage));

  function elegir(id: TemaId) {
    setActual(id);
    aplicarTema(id, document.documentElement, barra());
    guardarTema(localStorage, id);
  }

  return (
    <section className="bloque" aria-label="Tema">
      <h3 className="subtitulo">Tema</h3>
      <p className="vacio">Solo cambian los colores. Se recuerda en este dispositivo.</p>
      <div className="opciones temas">
        {TEMAS.map((t) => (
          <button key={t.id} type="button" className="opcion" aria-pressed={t.id === actual} onClick={() => elegir(t.id)}>
            <span className="opcion-titulo">{t.nombre}</span>
            <span className="muestra" aria-hidden="true">
              <span style={{ background: t.fondo }} />
              <span style={{ background: t.acento }} />
            </span>
            <span className="opcion-detalle">{t.modo === 'oscuro' ? 'Oscuro' : 'Claro'} · {t.detalle}</span>
          </button>
        ))}
      </div>
    </section>
  );
}
