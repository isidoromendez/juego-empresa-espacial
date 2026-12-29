import { EMPRESA_DEL_JUGADOR, mundoDe } from '@light-delay/modelo';
import { doc, onSnapshot } from 'firebase/firestore';
import { useEffect, useState } from 'react';
import { AjustesDeIA } from './AjustesDeIA.js';
import { tituloDeAjustes, volverDe, type PantallaDeAjustes } from './ajustes.js';
import { Avisos } from './Avisos.js';
import { Diagnostico } from './Diagnostico.js';
import { db } from './firebase.js';
import { salir } from './sesion.js';
import { Temas } from './Temas.js';
import { VERSION_DE_LA_APP } from './version.js';

interface Props {
  uid: string;
  pantalla: PantallaDeAjustes;
  nombreDeEmpresa: string | null;
  ir: (p: PantallaDeAjustes | null) => void;
}

/** Ajustes: de Light Delay (tema, avisos, diagnóstico, cuenta) y de la empresa (sueldos; los lineamientos vienen después). */
export function Ajustes({ uid, pantalla, nombreDeEmpresa, ir }: Props) {
  const volver = volverDe(pantalla);
  return (
    <>
      <button type="button" className="boton" onClick={() => ir(volver)}>Volver</button>
      {pantalla !== 'diagnostico' && <h1 className="titulo">{tituloDeAjustes(pantalla, nombreDeEmpresa)}</h1>}
      {pantalla === 'indice' ? (
        <div className="opciones ajustes-indice">
          <button type="button" className="opcion" onClick={() => ir('juego')}>
            <span className="opcion-titulo">Light Delay</span>
            <span className="opcion-detalle">Tema, tu IA, avisos, costo de IA y cuenta</span>
          </button>
          <button type="button" className="opcion" onClick={() => ir('empresa')}>
            <span className="opcion-titulo">{nombreDeEmpresa ?? 'Tu empresa'}</span>
            <span className="opcion-detalle">Sueldos y lineamientos</span>
          </button>
        </div>
      ) : pantalla === 'juego' ? (
        <AjustesDelJuego uid={uid} ir={ir} />
      ) : pantalla === 'empresa' ? (
        <AjustesDeLaEmpresa uid={uid} />
      ) : (
        <Diagnostico uid={uid} />
      )}
    </>
  );
}

function AjustesDelJuego({ uid, ir }: { uid: string; ir: Props['ir'] }) {
  return (
    <>
      <Temas />
      <AjustesDeIA uid={uid} />
      <Avisos uid={uid} />
      <section className="bloque" aria-label="Costo de IA y diagnóstico">
        <h3 className="subtitulo">Costo de IA y diagnóstico</h3>
        <div className="formulario">
          <button type="button" className="boton" onClick={() => ir('diagnostico')}>Abrir</button>
        </div>
      </section>
      <section className="bloque" aria-label="Cuenta">
        <h3 className="subtitulo">Cuenta</h3>
        <div className="formulario">
          <button type="button" className="boton" onClick={() => void salir()}>Salir</button>
        </div>
      </section>
      <section className="bloque" aria-label="Versión">
        <h3 className="subtitulo">Versión</h3>
        <p>{VERSION_DE_LA_APP}</p>
      </section>
    </>
  );
}

function AjustesDeLaEmpresa({ uid }: { uid: string }) {
  const [dia, setDia] = useState<number | null>(null);
  useEffect(
    () =>
      onSnapshot(
        doc(db, `mundos/${mundoDe(uid)}/empresas/${EMPRESA_DEL_JUGADOR}/privado/finanzas`),
        (d) => setDia(d.exists() ? Number(d.get('diaPagoSueldos')) : null),
        () => undefined,
      ),
    [uid],
  );
  return (
    <>
      <section className="bloque" aria-label="Sueldos">
        <h3 className="subtitulo">Sueldos</h3>
        <p>{dia === null ? 'Sin datos todavía.' : `Se pagan el día ${dia} de cada mes.`}</p>
        <p className="vacio">Por ahora no se puede cambiar.</p>
      </section>
      <section className="bloque" aria-label="Lineamientos">
        <h3 className="subtitulo">Lineamientos</h3>
        <p className="vacio">Más adelante vas a poder fijar acá cómo querés que se maneje la empresa.</p>
      </section>
    </>
  );
}
