import { describe, expect, it } from 'vitest';
import { pantallaDeLaDireccion, tituloDeAjustes, volverDe, type PantallaDeAjustes } from './ajustes.js';

describe('volver en Ajustes', () => {
  it('cada pantalla sube un nivel hasta salir a las pestañas', () => {
    expect(volverDe('diagnostico')).toBe('juego');
    expect(volverDe('juego')).toBe('indice');
    expect(volverDe('empresa')).toBe('indice');
    expect(volverDe('indice')).toBeNull();
  });

  it('desde cualquier pantalla se llega a las pestañas', () => {
    for (const inicial of ['indice', 'juego', 'empresa', 'diagnostico'] as PantallaDeAjustes[]) {
      let p: PantallaDeAjustes | null = inicial;
      for (let i = 0; i < 4 && p !== null; i++) p = volverDe(p);
      expect(p).toBeNull();
    }
  });
});

describe('pantallaDeLaDireccion', () => {
  it('#diagnostico abre el diagnóstico; lo demás, las pestañas', () => {
    expect(pantallaDeLaDireccion('#diagnostico')).toBe('diagnostico');
    expect(pantallaDeLaDireccion('#ingreso')).toBeNull();
    expect(pantallaDeLaDireccion('')).toBeNull();
  });
});

describe('tituloDeAjustes', () => {
  it('usa el nombre de la empresa cuando existe', () => {
    expect(tituloDeAjustes('indice', 'ACME')).toBe('Ajustes');
    expect(tituloDeAjustes('juego', 'ACME')).toBe('Ajustes de Light Delay');
    expect(tituloDeAjustes('empresa', 'ACME')).toBe('Ajustes de ACME');
    expect(tituloDeAjustes('empresa', null)).toBe('Ajustes de la empresa');
    expect(tituloDeAjustes('diagnostico', null)).toBe('Costo de IA y diagnóstico');
  });
});
