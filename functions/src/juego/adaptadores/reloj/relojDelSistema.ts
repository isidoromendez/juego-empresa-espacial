import type { Reloj } from '../../puertos/reloj.js';

export const relojDelSistema: Reloj = { ahora: () => new Date() };
