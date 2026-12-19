import { onSchedule } from 'firebase-functions/v2/scheduler';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { LimpiezaFirestore } from '../juego/adaptadores/firestore/limpiezaFirestore.js';
import { relojDelSistema } from '../juego/adaptadores/reloj/relojDelSistema.js';
import { limpiezaDiaria } from '../juego/aplicacion/limpieza.js';

/** Una vez por día borra de la bandeja de salida y de los anexos lo que ya es historia vieja. */
export const limpiezaProgramada = onSchedule({ region: 'us-central1', schedule: 'every day 04:17', timeZone: 'America/Argentina/Buenos_Aires', timeoutSeconds: 300, memory: '256MiB' }, async () => {
  const r = await limpiezaDiaria(new LimpiezaFirestore(baseDeDatos()), relojDelSistema.ahora().getTime());
  console.log(JSON.stringify({ limpiezaProgramada: r }));
});
