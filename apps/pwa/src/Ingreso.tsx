import { useState } from 'react';
import { AvisoDePrivacidad } from './AvisoDePrivacidad.js';
import { ingresoDePruebaActivo } from './ingresoDePrueba.js';
import { entrarConCorreo, entrarConGoogle } from './sesion.js';

/** Códigos de Firebase Auth que no son un error para el jugador (cerró la ventana). */
const CANCELADO = ['auth/popup-closed-by-user', 'auth/cancelled-popup-request'];

export function Ingreso({ aviso }: { aviso: string | null }) {
  const [error, setError] = useState<string | null>(null);
  const [entrando, setEntrando] = useState(false);

  async function entrarDePrueba(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = new FormData(e.currentTarget);
    setError(null);
    setEntrando(true);
    try {
      await entrarConCorreo(String(datos.get('correo') ?? ''), String(datos.get('clave') ?? ''));
    } catch {
      setError('No pudimos entrar con ese correo y esa contraseña.');
    } finally {
      setEntrando(false);
    }
  }

  async function entrar() {
    setError(null);
    setEntrando(true);
    try {
      await entrarConGoogle();
    } catch (e) {
      const codigo = (e as { code?: string }).code ?? '';
      if (!CANCELADO.includes(codigo)) setError('No pudimos entrar con Google. Probá de nuevo.');
    } finally {
      setEntrando(false);
    }
  }

  return (
    <div className="consola">
      <header className="cabecera">
        <span className="marca">LIGHT DELAY</span>
      </header>
      <main className="contenido ingreso">
        <h1 className="titulo">Ingreso</h1>
        <p className="vacio">Tu empresa te espera. Entrá con tu cuenta de Google para seguir donde la dejaste.</p>
        <button type="button" className="boton" onClick={entrar} disabled={entrando}>
          {entrando ? 'Entrando…' : 'Entrar con Google'}
        </button>
        {ingresoDePruebaActivo(location.hash) && (
          <form onSubmit={(e) => void entrarDePrueba(e)} className="ingreso">
            <label>
              Correo de prueba <input name="correo" type="email" autoComplete="username" required />
            </label>
            <label>
              Contraseña <input name="clave" type="password" autoComplete="current-password" required />
            </label>
            <button type="submit" className="boton" disabled={entrando}>
              Entrar (prueba)
            </button>
          </form>
        )}
        <AvisoDePrivacidad abierto />
        {(error ?? aviso) && (
          <p className="error" role="alert">
            {error ?? aviso}
          </p>
        )}
      </main>
    </div>
  );
}
