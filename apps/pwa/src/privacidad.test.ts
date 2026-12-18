import { describe, expect, it } from 'vitest';
import { TEXTO_DE_PRIVACIDAD } from './privacidad.js';

describe('aviso de privacidad', () => {
  const texto = TEXTO_DE_PRIVACIDAD.join(' ');
  it('dice que no se toma ningún dato personal, para qué sirve y que no se puede desactivar', () => {
    expect(texto).toMatch(/ningún dato personal/);
    expect(texto).toMatch(/situaciones no contempladas/);
    expect(texto).toMatch(/no hay nada que activar ni desactivar/);
  });
  it('no promete una opción de rechazo', () => {
    expect(texto).not.toMatch(/aceptar|optar|rechazar|consentimiento/i);
  });
});
