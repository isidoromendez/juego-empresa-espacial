import { useState } from 'react';
import { ejecutar } from './api.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

const IMPREVISTOS = [
  { tipo: 'tormenta-solar', texto: 'Tormenta solar' },
  { tipo: 'falla-de-componente', texto: 'Falla de componente' },
  { tipo: 'escasez-de-combustible', texto: 'Escasez de combustible' },
] as const;

/** Herramienta de administrador: fuerza un imprevisto ya, para ver sus efectos sin esperar la probabilidad. */
export function ForzarImprevisto() {
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  async function forzar(imprevisto: (typeof IMPREVISTOS)[number]['tipo']) {
    setTrabajando(true);
    setEstado('Forzando…');
    try {
      const r = await ejecutar({ tipo: 'forzarImprevisto', imprevisto });
      if (r.tipo !== 'imprevisto-forzado') throw new Error('Respuesta inesperada');
      setEstado(r.resultado);
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo forzar el imprevisto (solo un administrador puede).'));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <section className="adm-tarjeta" aria-label="Forzar un imprevisto">
      <h3 className="adm-titulo">Forzar un imprevisto</h3>
      <div className="adm-botones">
        {IMPREVISTOS.map((i) => (
          <button key={i.tipo} type="button" className="boton boton-chico" disabled={trabajando} onClick={() => void forzar(i.tipo)}>
            {i.texto}
          </button>
        ))}
      </div>
      <p className="vacio">{estado}</p>
    </section>
  );
}
