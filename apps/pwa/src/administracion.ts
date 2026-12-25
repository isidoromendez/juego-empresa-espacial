import { ConsultaAdmin, RespuestaAdmin } from '@light-delay/modelo';
import { httpsCallable } from 'firebase/functions';
import { functions } from './firebase.js';

const llamar = httpsCallable<unknown, unknown>(functions, 'administracion');

/** Cliente de la función `administracion` (solo lectura, solo para administradores): valida lo que manda y lo que recibe. */
export async function consultar(consulta: ConsultaAdmin): Promise<RespuestaAdmin> {
  const resultado = await llamar(ConsultaAdmin.parse(consulta));
  return RespuestaAdmin.parse(resultado.data);
}
