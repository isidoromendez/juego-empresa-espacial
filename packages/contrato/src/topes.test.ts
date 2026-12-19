import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const RAIZ = fileURLToPath(new URL('../../../', import.meta.url));
const CARPETAS = ['packages/motor/src', 'packages/modelo/src', 'packages/contrato/src', 'functions/src'];
const TOPES = join('packages', 'contrato', 'src', 'topes.ts');

/** Nombres que declaran un tope o un plazo de poda: tienen que vivir en `topes.ts`. */
const PATRON = /^export const ((?:MAX_|LIMITE_DURO|PODA_|GUARDAR_|TOPE_)[A-Z0-9_]*)\b/;

/**
 * Pendientes de la etapa 4 (docs/arquitectura-miembros-y-modelos.md, sección 15.2): son valores de comportamiento
 * que pasan a ser dato de la persona o parámetros del juego, no topes de seguridad. Salen de esta lista cuando se migran.
 */
const PENDIENTES_DE_ETAPA_4 = new Set(['TOPE_DE_CONFIANZA_POR_HISTORIAL', 'TOPE_DE_AVISOS_POR_DIA', 'TOPE_DE_EMERGENCIAS_POR_DIA', 'MAXIMO_DE_PEDIDOS_ABIERTOS']);

function archivos(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    if (n === 'node_modules' || n === 'dist' || n === 'lib') return [];
    return statSync(p).isDirectory() ? archivos(p) : p.endsWith('.ts') && !p.endsWith('.test.ts') ? [p] : [];
  });
}

describe('topes duros de seguridad', () => {
  it('están todos en un solo archivo', () => {
    const sueltos: string[] = [];
    for (const c of CARPETAS) {
      for (const f of archivos(join(RAIZ, c))) {
        const rel = relative(RAIZ, f).split(sep).join(sep);
        if (rel === TOPES) continue;
        for (const linea of readFileSync(f, 'utf-8').split('\n')) {
          const m = PATRON.exec(linea);
          if (m && !PENDIENTES_DE_ETAPA_4.has(m[1]!)) sueltos.push(`${rel}: ${m[1]}`);
        }
      }
    }
    expect(sueltos, 'Estos topes tienen que moverse a packages/contrato/src/topes.ts').toEqual([]);
  });

  it('los pendientes de la etapa 4 todavía existen (si ya no están, sacarlos de la lista)', () => {
    const todo = CARPETAS.flatMap((c) => archivos(join(RAIZ, c))).map((f) => readFileSync(f, 'utf-8')).join('\n');
    for (const n of PENDIENTES_DE_ETAPA_4) expect(todo, n).toContain(`export const ${n}`);
  });
});
