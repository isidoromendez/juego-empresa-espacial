import { describe, expect, it } from 'vitest';
import { MAX_POSTURAS_POR_MIEMBRO, MAX_PROPUESTAS_POR_LECTURA } from '@light-delay/contrato';
import { type FichaDelProveedor, anotarHecho, historialVacio, memoriaVacia } from './index.js';
import { type PropuestaDeReflexion, aplicarReflexion, catalogoDeFamilias, ejemploDeEstructura, hastaDeReflexion, reflexionDebida, sistemaDeReflexion, usuarioDeReflexion } from './reflexion.js';

const T0 = Date.parse('2026-12-01T10:00:00.000Z');
const DIA = 86_400_000;
const AHORA = T0 + 8 * DIA;
const DUENO = 'e-jugador';

const ficha = (hechos = 4): FichaDelProveedor => {
  let h = historialVacio('p-1');
  for (let i = 0; i < hechos; i++) h = anotarHecho(h, { enMs: T0 + 1000 * (i + 1), clase: i === 2 ? 'error' : 'acierto', area: 'pedidos', sujeto: 'e-selene' });
  return { personaId: 'p-1', nombre: 'Tomás Aguirre', estado: 'activa', creadaEnMs: T0, rasgos: { cautela: 0.7, ambicion: 0.3, empatia: 0.5, disciplina: 0.8 }, defectos: ['temerario'], relaciones: { [DUENO]: { confianza: 0, lealtad: 0.3, roces: 0 } }, memoria: memoriaVacia('p-1'), historial: h };
};
const postura = (cliente = 'e-selene'): PropuestaDeReflexion => ({ tipo: 'postura', estructura: { familia: 'pedidos', 'cuando.cliente': cliente, 'hace.nivel': 'consultar' }, texto: 'Con Selene, mejor consultar.' });

describe('cuándo le toca reflexionar', () => {
  it('con pocos hechos o poco tiempo no le toca; con varios hechos y una semana, sí', () => {
    expect(reflexionDebida(ficha(2), AHORA)).toBe(false);
    expect(reflexionDebida(ficha(4), T0 + 2 * DIA)).toBe(false);
    expect(reflexionDebida(ficha(4), AHORA)).toBe(true);
  });
  it('una persona terminada no reflexiona', () => {
    expect(reflexionDebida({ ...ficha(4), estado: 'terminada' }, AHORA)).toBe(false);
  });
});

describe('aplicar lo que propuso', () => {
  it('guarda la postura, avanza la marca y conserva los contadores', () => {
    const f = ficha();
    const r = aplicarReflexion(f, DUENO, [postura()], hastaDeReflexion(f), AHORA);
    expect(r.ficha.memoria.datos.filter((d) => d.clase === 'postura')).toHaveLength(1);
    expect(r.ficha.historial.recientes).toEqual([]);
    expect(r.ficha.historial.totales['acierto|pedidos']).toBe(3);
    expect(reflexionDebida(r.ficha, AHORA + 1000)).toBe(false);
  });

  it('el ajuste de relación sale acotado a ±0,1 y se admite uno solo por reflexión', () => {
    const f = ficha();
    const r = aplicarReflexion(f, DUENO, [{ tipo: 'ajustar-relacion', confianza: 0.9 }, { tipo: 'ajustar-relacion', confianza: 0.9 }], hastaDeReflexion(f), AHORA);
    expect(r.ficha.relaciones[DUENO]!.confianza).toBeCloseTo(0.1, 5);
    expect(r.aplicadas).toHaveLength(1);
    expect(r.rechazadas).toHaveLength(1);
  });

  it('una postura absurda se rechaza, pero la reflexión igual se cierra', () => {
    const f = ficha();
    const r = aplicarReflexion(f, DUENO, [{ tipo: 'postura', estructura: { familia: 'pedidos', 'hace.umbral': 9_999_999 }, texto: 'x' }], hastaDeReflexion(f), AHORA);
    expect(r.ficha.memoria.datos).toEqual([]);
    expect(r.rechazadas).toHaveLength(1);
    expect(r.ficha.historial.recientes).toEqual([]);
  });

  it('un caso no cubierto se arma solo con piezas del catálogo y es uno por reflexión', () => {
    const f = ficha();
    const caso = { tipo: 'caso-no-cubierto' as const, area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' };
    const r = aplicarReflexion(f, DUENO, [caso, caso, { ...caso, area: 'hackear' }], hastaDeReflexion(f), AHORA);
    expect(r.casos).toEqual([{ area: 'riesgo', disparador: 'clima-espacial', cambio: 'prioridad-de-trabajo' }]);
    expect(r.rechazadas).toHaveLength(2);
  });

  it('aplica pocas propuestas por reflexión', () => {
    const f = ficha();
    const muchas = Array.from({ length: MAX_PROPUESTAS_POR_LECTURA + 2 }, (_, i) => postura(`e-${i}`));
    const r = aplicarReflexion(f, DUENO, muchas, hastaDeReflexion(f), AHORA);
    expect(r.aplicadas).toHaveLength(MAX_PROPUESTAS_POR_LECTURA);
    expect(r.rechazadas).toHaveLength(2);
  });

  it('el tope de posturas: al llenarse sale la más vieja', () => {
    let f = ficha();
    for (let i = 0; i < MAX_POSTURAS_POR_MIEMBRO + 3; i++) {
      f = anotarHechos(f, i);
      f = aplicarReflexion(f, DUENO, [postura(`e-${i}`)], hastaDeReflexion(f), AHORA + i * 8 * DIA).ficha;
    }
    expect(f.memoria.datos.filter((d) => d.clase === 'postura').length).toBeLessThanOrEqual(MAX_POSTURAS_POR_MIEMBRO);
  });
});

function anotarHechos(f: FichaDelProveedor, vuelta: number): FichaDelProveedor {
  let h = f.historial;
  for (let k = 0; k < 3; k++) h = anotarHecho(h, { enMs: AHORA + vuelta * 8 * DIA - 3000 + k, clase: 'acierto', area: 'pedidos' });
  return { ...f, historial: h };
}

describe('lo que se le muestra a la persona', () => {
  it('contadores y hechos nuevos, sin números de la relación; y el catálogo sale de los datos', () => {
    const u = usuarioDeReflexion(ficha(), DUENO, AHORA);
    expect(u).toContain('acierto / pedidos: 3');
    expect(u).toContain('LO QUE PASÓ DESDE LA ÚLTIMA VEZ');
    expect(u).not.toMatch(/confianza|lealtad|roces|-?\d\.\d{2}/i);
    expect(u).not.toMatch(/temerario/); // los defectos no se le muestran
    expect(sistemaDeReflexion()).toContain('familia "pedidos"');
    expect(sistemaDeReflexion()).toContain('hace.nivel (consultar | aceptar-solo)');
    expect(catalogoDeFamilias()).toContain('familia "pedidos"');
    expect(JSON.parse(ejemploDeEstructura()).familia).toBeTruthy();
  });

  it('lo que el dueño le pidió figura como texto, sin la estructura', () => {
    const f = { ...ficha(), memoria: { personaId: 'p-1', datos: [{ id: 'c1', clase: 'costumbre' as const, texto: 'Parte cada 12 horas', estructura: { parteCadaHoras: 12 }, origen: 'dueno-en-chat' as const, desdeMs: T0 }] } };
    const u = usuarioDeReflexion(f, DUENO, AHORA);
    expect(u).toContain('LO QUE TE PIDIÓ EL JEFE:');
    expect(u).toContain('- Parte cada 12 horas');
    expect(u).not.toContain('parteCadaHoras');
  });
});

describe('el documento de una persona no crece sin techo', () => {
  it('con muchísimos hechos y reflexiones sigue lejos de 1 MiB', () => {
    let f = ficha(0);
    for (let i = 0; i < 2000; i++) {
      f = { ...f, historial: anotarHecho(f.historial, { enMs: T0 + i, clase: i % 3 ? 'acierto' : 'error', area: 'pedidos', sujeto: `e-${i}` }) };
      if (i % 5 === 0) f = aplicarReflexion(f, DUENO, [postura(`e-${i}`)], hastaDeReflexion(f), T0 + i * 8 * DIA).ficha;
    }
    expect(JSON.stringify(f).length).toBeLessThan(200_000);
  });
});
