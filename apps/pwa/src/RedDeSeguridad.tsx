import { Component, type ErrorInfo, type ReactNode } from 'react';

/** Si algo falla al dibujar la app, en vez de dejar la pantalla en blanco avisa y ofrece volver a cargar. */
export class RedDeSeguridad extends Component<{ children: ReactNode }, { fallo: boolean }> {
  override state = { fallo: false };

  static getDerivedStateFromError(): { fallo: boolean } {
    return { fallo: true };
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('Falla al dibujar la app', error, info.componentStack);
  }

  override render(): ReactNode {
    if (!this.state.fallo) return this.props.children;
    return (
      <div className="consola carga" role="alert">
        <div className="carga-texto">
          <span className="carga-marca">Light Delay</span>
          <p className="carga-demora">Se cortó la señal con la central.</p>
          <p>Probá volver a cargar. Lo que tenías guardado sigue a salvo.</p>
          <button type="button" className="carga-reintentar" onClick={() => location.reload()}>
            Volver a cargar
          </button>
        </div>
      </div>
    );
  }
}
