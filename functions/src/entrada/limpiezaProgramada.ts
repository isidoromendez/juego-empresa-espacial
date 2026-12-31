import { onSchedule } from 'firebase-functions/v2/scheduler';
import { baseDeDatos } from '../juego/adaptadores/firestore/baseDeDatos.js';
import { LimpiezaFirestore } from '../juego/adaptadores/firestore/limpiezaFirestore.js';
import { limpiezaDiaria } from '../juego/aplicacion/limpieza.js';
import { RepositorioDePersonasFirestore } from '../personas/adaptadores/firestore/repositorioFirestore.js';
import { ProveedorDePersonas } from '../personas/aplicacion/proveedor.js';
import { estadoDeLaPlataforma, relojDeLaPlataforma } from './plataforma.js';

/** Una vez por día cada módulo poda lo suyo: el juego borra de la bandeja de salida y de los anexos lo que ya es historia vieja; el proveedor de personas, sus registros, respuestas y personas dadas de baja. */
export const limpiezaProgramada = onSchedule({ region: 'us-central1', schedule: 'every day 04:17', timeZone: 'America/Argentina/Buenos_Aires', timeoutSeconds: 300, memory: '256MiB' }, async () => {
  const plataforma = await estadoDeLaPlataforma(baseDeDatos());
  if (plataforma.estado === 'detenida') return;
  const ahoraMs = relojDeLaPlataforma(plataforma).ahora().getTime(); // la hora de los mundos: la real menos las pausas, así lo viejo no parece más viejo por haber estado detenida
  const r = await limpiezaDiaria(new LimpiezaFirestore(baseDeDatos()), ahoraMs);
  console.log(JSON.stringify({ limpiezaProgramada: r }));
  // La poda del proveedor no usa el modelo de lenguaje: no hace falta la clave.
  const proveedor = new ProveedorDePersonas({ repo: new RepositorioDePersonasFirestore(baseDeDatos()), modelo: { generar: async () => ({}) }, nuevoId: () => 'sin-uso', ahora: () => ahoraMs });
  console.log(JSON.stringify({ limpiezaDelProveedor: await proveedor.limpiarTodo(ahoraMs) }));
});
