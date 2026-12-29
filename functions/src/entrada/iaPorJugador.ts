import { lookup } from 'node:dns/promises';
import type { Firestore } from 'firebase-admin/firestore';
import { IAFirestore } from '../juego/adaptadores/firestore/iaFirestore.js';
import { ClasificadorConModelo } from '../juego/adaptadores/ia/clasificadorConModelo.js';
import { ClasificadorConRespaldo } from '../juego/adaptadores/ia/clasificadorConRespaldo.js';
import { ClasificadorDecision2 } from '../juego/adaptadores/ia/clasificadorDecision2.js';
import { ModeloPorJugador } from '../juego/adaptadores/ia/modeloPorJugador.js';
import { ModeloGemini } from '../juego/adaptadores/genkit/modeloGemini.js';
import { mundoActual } from '../juego/puertos/contextoDeMundo.js';
import type { ClasificadorDeEventos } from '../juego/puertos/clasificadorDeEventos.js';
import type { EntradaDeClasificar, SalidaDeClasificar } from '@light-delay/contrato';
import { esAdministradorPorUid } from './relojDeAdministrador.js';

/**
 * La IA de cada jugador (decidido por Isidoro el 29/12/2026: cada jugador pone su API key y gasta sus propios tokens, con el proveedor y el modelo que quiera).
 * `claveDeLaCasa` es la key de AI Studio de Light Delay: la usan solo los administradores sin IA propia (propuesta) y sirve además de secreto para cifrar las keys.
 */
export function iaPorJugador(db: Firestore, claveDeLaCasa: () => string, ahora: () => number = Date.now) {
  const repo = new IAFirestore(db, claveDeLaCasa);
  const modelo = new ModeloPorJugador({
    repo,
    esAdministrador: (uid) => esAdministradorPorUid(db, uid),
    casa: new ModeloGemini(claveDeLaCasa),
    claveDeLaCasa,
    ahora,
    resolver: async (host) => (await lookup(host, { all: true })).map((r) => r.address),
  });
  /** Clasifica con Decision 2 si la IA del mundo es de Google (rápido y barato) y, si no, con el modelo que eligió el jugador. */
  const clasificador: ClasificadorDeEventos = {
    async clasificar(entrada: EntradaDeClasificar): Promise<SalidaDeClasificar> {
      const mundoId = mundoActual();
      const clave = mundoId ? await modelo.claveDeGoogle(mundoId) : null;
      const conModelo = new ClasificadorConModelo(modelo);
      return (clave ? new ClasificadorConRespaldo(new ClasificadorDecision2(() => clave), conModelo) : conModelo).clasificar(entrada);
    },
  };
  return { repo, modelo, clasificador, iaDelMundo: (mundoId: string) => modelo.disponible(mundoId) };
}
