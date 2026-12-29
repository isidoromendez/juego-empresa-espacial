import { useState } from 'react';
import { ejecutar } from './api.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

const PASOS_DEL_RELOJ: readonly { readonly texto: string; readonly minutos: number }[] = [
  { texto: '+1 hora', minutos: 60 },
  { texto: '+6 horas', minutos: 360 },
  { texto: '+1 día', minutos: 1440 },
  { texto: '+3 días', minutos: 4320 },
];

/** Herramienta de administrador (el servidor se lo niega al resto): adelanta el reloj del mundo para probar viajes y esperas sin esperar. Vive en la pantalla de administración. */
export function AdelantarReloj() {
  const [estado, setEstado] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  async function adelantar(minutos: number) {
    setTrabajando(true);
    setEstado('Adelantando…');
    try {
      const r = await ejecutar({ tipo: 'adelantarReloj', minutos });
      if (r.tipo !== 'reloj-adelantado') throw new Error('Respuesta inesperada');
      setEstado(`Listo: el mundo va ${(r.desfaseMs / 3_600_000).toFixed(1)} h adelantado. Hora del mundo: ${new Date(Date.now() + r.desfaseMs).toLocaleString('es-AR')}.`);
    } catch (e) {
      setEstado(textoDeError(e, enLinea(), 'No se pudo adelantar el reloj (solo un administrador puede).'));
    } finally {
      setTrabajando(false);
    }
  }
  return (
    <section className="adm-tarjeta" aria-label="Adelantar el reloj">
      <h3 className="adm-titulo">Adelantar el reloj del mundo</h3>
      <div className="adm-botones">
        {PASOS_DEL_RELOJ.map((p) => (
          <button key={p.minutos} type="button" className="boton boton-chico" disabled={trabajando} onClick={() => void adelantar(p.minutos)}>
            {p.texto}
          </button>
        ))}
      </div>
      <p className="vacio">{estado}</p>
    </section>
  );
}
