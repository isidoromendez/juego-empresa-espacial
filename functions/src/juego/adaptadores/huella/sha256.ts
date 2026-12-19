import { createHash } from 'node:crypto';
import type { Huella } from '../../puertos/huella.js';

export const huellaSha256: Huella = (texto) => createHash('sha256').update(texto).digest('hex');
