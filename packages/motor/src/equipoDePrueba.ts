/**
 * Gente escrita a mano para pruebas y herramientas (se pasa como `equipoInicial` a `crearPartida`). Una partida de verdad no la usa:
 * la empresa empieza solo con su ayudante, que nace del motor de miembros, y el resto se consigue contratando.
 */
import type { Semilla } from './partida.js';

/** Gerente de operaciones de pruebas; conserva el id `p-orbital` que usan los tests. */
export const GERENTE_DE_PRUEBA: Semilla = { id: 'p-orbital', nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones', llevaLaEmpresa: true };
/** Piloto de pruebas; conserva el id `p-piloto` que usan los tests. */
export const PILOTO_DE_PRUEBA: Semilla = { id: 'p-piloto', nombre: 'Lucía Pereyra', puesto: 'Piloto' };
export const EQUIPO_DE_PRUEBA: readonly Semilla[] = [PILOTO_DE_PRUEBA, GERENTE_DE_PRUEBA];
