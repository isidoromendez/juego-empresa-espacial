import { defineSecret } from 'firebase-functions/params';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { barridoDeAvisos } from '../juego/aplicacion/avisos.js';
import { BandejaFirestore } from '../juego/adaptadores/firestore/bandejaFirestore.js';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { NotificadorFcm } from '../juego/adaptadores/firestore/notificadorFcm.js';
import { RegistroFirestore } from '../juego/adaptadores/firestore/registroFirestore.js';
import { iaPorJugador } from './iaPorJugador.js';
import { correrPasada } from './pasada.js';
import { cuentasConDesfase } from './relojDeAdministrador.js';
import { estadoDeLaPlataforma, relojDeLaPlataforma } from './plataforma.js';
import { pasadasPorReloj } from './relojesPorMundo.js';

const GEMINI_API_KEY = defineSecret('GEMINI_API_KEY');

/** Cada minuto (antes cada 10: lo que un miembro cuenta después de hacer algo, como cómo salió un préstamo, tardaba hasta diez minutos en llegar) pone al día los mundos con eventos vencidos que no están hibernados y despacha los avisos que quedaron en cola. */
export const motorProgramado = onSchedule(
  { region: 'us-central1', secrets: [GEMINI_API_KEY], schedule: 'every 1 minutes', maxInstances: 1, timeoutSeconds: 300, memory: '512MiB' },
  async () => {
    const db = baseDeDatos();
    const plataforma = await estadoDeLaPlataforma(db);
    if (plataforma.estado === 'detenida') {
      console.log(JSON.stringify({ motorProgramado: 'plataforma-detenida' }));
      return;
    }
    const relojReal = relojDeLaPlataforma(plataforma);
    const ia = iaPorJugador(db, () => GEMINI_API_KEY.value());
    // Cada mundo avanza una sola vez por minuto y con su propio reloj: el real, o el adelantado de su administrador.
    for (const p of pasadasPorReloj(relojReal, await cuentasConDesfase(db), plataforma.pausaAcumuladaMs)) {
      const r = await correrPasada(db, ia.modelo, p.reloj, p.leToca, ia.clasificador, ia.iaDelMundo);
      console.log(JSON.stringify({ motorProgramado: p.etiqueta, ...r }));
    }
    const avisos = await barridoDeAvisos({ registro: new RegistroFirestore(db), notificador: new NotificadorFcm(), bandeja: new BandejaFirestore(db) }, relojReal.ahora().getTime());
    console.log(JSON.stringify({ barridoDeAvisos: avisos }));
  },
);
