/**
 * Gente escrita a mano para pruebas y herramientas (se pasa como `equipoInicial` a `crearPartida`). Una partida de verdad no la usa:
 * la empresa empieza solo con su ayudante, que nace del motor de miembros, y el resto se consigue contratando.
 */
import { BASE_SELENE } from './lugares.js';
import type { ClienteAMano, Semilla } from './partida.js';

/** Gerente de operaciones de pruebas; conserva el id `p-orbital` que usan los tests. */
export const GERENTE_DE_PRUEBA: Semilla = { id: 'p-orbital', nombre: 'Tomás Aguirre', puesto: 'Gerente de operaciones', llevaLaEmpresa: true };
/** Piloto de pruebas; conserva el id `p-piloto` que usan los tests. */
export const PILOTO_DE_PRUEBA: Semilla = { id: 'p-piloto', nombre: 'Lucía Pereyra', puesto: 'Piloto' };
export const EQUIPO_DE_PRUEBA: readonly Semilla[] = [PILOTO_DE_PRUEBA, GERENTE_DE_PRUEBA];

const bien = (nombre: string, porDia: number, capacidadKg: number, inicialKg: number) => ({ nombre, porDia, capacidadKg, inicialKg });
/** Clientes de pruebas, con números fijos. */
export const SELENE_DE_PRUEBA: ClienteAMano = {
  id: 'e-selene',
  nombre: 'Selene Minerales',
  rubro: 'minería lunar',
  perfil: { sitio: 'luna', consume: [bien('víveres y repuestos', 100, 4000, 1150)], produce: [bien('ilmenita refinada', 150, 3000, 1500)], pedidoMinKg: 200, pedidoMaxKg: 800 },
  contacto: { id: 'p-selene', nombre: '', puesto: 'Responsable de planta', ubicacion: BASE_SELENE },
};
export const ORBITAL_DE_PRUEBA: ClienteAMano = {
  id: 'e-orbital',
  nombre: 'Orbital Sur',
  rubro: 'transporte orbital',
  perfil: { sitio: 'tierra', consume: [bien('hielo lunar para propelente', 80, 3000, 1000)], produce: [bien('carga excedente', 110, 2500, 800)], pedidoMinKg: 200, pedidoMaxKg: 800 },
};
export const CLIENTES_DE_PRUEBA: readonly ClienteAMano[] = [SELENE_DE_PRUEBA, ORBITAL_DE_PRUEBA];
