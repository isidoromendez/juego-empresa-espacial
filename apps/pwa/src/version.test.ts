import { describe, expect, it } from 'vitest';
import { VERSION_DE_LA_APP } from './version.js';

describe('versión de la app', () => {
  it('siempre hay un texto para mostrar, también sin build', () => {
    expect(VERSION_DE_LA_APP.length).toBeGreaterThan(0);
  });
});
