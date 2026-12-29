import { useEffect, useState } from 'react';
import { activarAvisos, estadoDeAvisos, renovarAvisos, type EstadoDeAvisos } from './avisos.js';
import { enLinea } from './conexion.js';
import { textoDeError } from './errores.js';

const TEXTO_DE_AVISOS: Record<Exclude<EstadoDeAvisos, 'cargando' | 'por-activar' | 'activados'>, string> = {
  'sin-clave': 'Los avisos con la app cerrada todavía no están disponibles.',
  'instalar-en-iphone': 'En iPhone, para recibir avisos hay que instalar la app: en Safari tocá Compartir, después "Agregar a pantalla de inicio", y abrila desde ahí. Hace falta iOS 16.4 o más.',
  'no-soportado': 'Este navegador no permite avisos con la app cerrada.',
  bloqueado: 'Los avisos están bloqueados. Se habilitan desde los ajustes del navegador o del celular, en los permisos de este sitio.',
};

/** Estado de los avisos de este dispositivo; de paso renueva la suscripción si ya estaban activos. */
export function useEstadoDeAvisos(uid: string): [EstadoDeAvisos, (e: EstadoDeAvisos) => void] {
  const [estado, setEstado] = useState<EstadoDeAvisos>('cargando');
  useEffect(() => {
    void estadoDeAvisos().then(setEstado);
    void renovarAvisos(uid).catch(() => undefined);
  }, [uid]);
  return [estado, setEstado];
}

/** Avisos push (PR 7.2), ahora en Ajustes de Light Delay: lo importante que no viste, juntado en pocas notificaciones; de 23 a 8 no suenan, hay un tope de 5 por día y lo que sobra espera. */
export function Avisos({ uid }: { uid: string }) {
  const [estado, setEstado] = useEstadoDeAvisos(uid);
  const [error, setError] = useState<string | null>(null);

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

/** En Operaciones: un recordatorio corto mientras los avisos se puedan activar y no lo estén. */
export function RecordatorioDeAvisos({ uid, irAAjustes }: { uid: string; irAAjustes: () => void }) {
  const [estado] = useEstadoDeAvisos(uid);
  if (estado !== 'por-activar') return null;
  return (
    <section className="bloque" aria-label="Avisos">
      <h3 className="subtitulo">Avisos</h3>
      <p className="vacio">Todavía no activaste los avisos en este dispositivo.</p>
      <button type="button" className="boton" onClick={irAAjustes}>Ir a Ajustes</button>
    </section>
  );
}
