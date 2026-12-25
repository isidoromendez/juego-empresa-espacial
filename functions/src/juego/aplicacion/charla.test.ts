import { EntradaDeDespertar } from '@light-delay/contrato';
import { EQUIPO_DE_PRUEBA, crearPartida, publicarAviso } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { catalogoDeCharla, INSTRUCCIONES_DE_CHARLA, novedadesDeCharla } from './charla.js';

const n = () => crearPartida({ semilla: 5, ahoraMs: 0, duenoUid: 'u1', nombreEmpresa: 'Astilleros', rubro: 'turismo', equipoInicial: EQUIPO_DE_PRUEBA });
const texto = (nucleo: ReturnType<typeof n>, id: string, msg = 'hola', recientes: { de: 'jugador' | 'persona'; texto: string }[] = []) =>
  novedadesDeCharla(nucleo, id, msg, recientes).map((x) => x.texto).join('\n');

describe('lo que se le cuenta a la persona en la charla', () => {
  it('trae la empresa, los hechos del mundo y el mensaje del jefe como dicho por el dueño; nunca rasgos ni números', () => {
    const nov = novedadesDeCharla(n(), 'p-piloto', 'Hola, ¿cómo va todo?', []);
    expect(nov.at(-1)).toEqual({ origen: 'dueno', texto: 'Hola, ¿cómo va todo?' });
    const t = nov.map((x) => x.texto).join('\n');
    expect(t).toContain('EMPRESA: Astilleros (turismo).');
    expect(t).not.toMatch(/cautela|empatía|\d\.\d/);
  });

  it('incluye los hechos del mundo: la flota real y que no hay otros lanzamientos', () => {
    const t = texto(n(), 'p-piloto');
    expect(t).toContain('HECHOS DEL MUNDO: la flota del jefe es');
    expect(t).toContain('LN-CG-0001');
    expect(t).toContain('No hay otros cargueros, lanzamientos ni cargas programados');
    expect(INSTRUCCIONES_DE_CHARLA).toContain('HECHOS DEL MUNDO');
  });

  it('los hechos incluyen los avisos publicados y cuántos candidatos llegaron', () => {
    expect(texto(n(), 'p-1')).toContain('Contratación: no hay avisos publicados.');
    const conAviso = publicarAviso(n(), 'e-jugador', 'Piloto', 0).nucleo;
    expect(texto(conAviso, 'p-1')).toContain('aviso de piloto abierto (0 de 3 candidatos recibidos)');
  });

  it('la conversación reciente se limita y va antes del mensaje de ahora', () => {
    const recientes = Array.from({ length: 12 }, (_, i) => ({ de: 'jugador' as const, texto: `msg ${i}` }));
    const t = texto(n(), 'p-selene', 'último', recientes);
    expect(t).toContain('Jefe: msg 11');
    expect(t).not.toContain('msg 0');
  });

  it('es determinístico y personas distintas dan novedades distintas', () => {
    expect(texto(n(), 'p-piloto')).toBe(texto(n(), 'p-piloto'));
    expect(texto(n(), 'p-piloto')).not.toBe(texto(n(), 'p-selene'));
  });
  it('le cuenta lo que está por pasar con la hora exacta y que puede ponerse un despertador, para acordarse él', () => {
    const base = n();
    const nave = Object.keys(base.mundo.activos)[0]!;
    const conViaje = { ...base, agenda: [...base.agenda, { id: 'ev-x', orden: 999, en: base.avanzadoHasta + 3_600_000, tipo: 'regreso-de-nave', datos: { activoId: nave } }] } as typeof base;
    const t = texto(conViaje, 'p-orbital');
    expect(t).toContain('AGENDA DE LA EMPRESA');
    expect(t).toContain('Regreso de nave a las');
    expect(t).toContain(`pideDespertarEnMs: ${base.avanzadoHasta + 3_600_000}`);
    expect(t).toContain('nadie más te lo va a recordar');
    expect(t).toContain('AHORA:');
  });
});

describe('el catálogo de la charla', () => {
  it('gastar está disponible solo para quien tiene autoridad sobre la plata', () => {
    expect(catalogoDeCharla('Piloto')[0]!.estado).toBe('no-disponible');
    expect(catalogoDeCharla('Piloto')[0]!.motivoNoDisponible).toBeTruthy();
  });
});

describe('lo no leído del canal', () => {
  it('con muchos mensajes largos igual entra en el límite de una novedad del contrato', () => {
    const nucleo = n();
    const largos = Array.from({ length: 30 }, (_, i) => ({ deId: 'jugador', deNombre: 'Jefe', texto: 'x'.repeat(400), txMs: i * 1000 }));
    const novedades = novedadesDeCharla(nucleo, 'p-orbital', 'hola', [], { canalDeEmpresa: { noLeidos: largos } });
    const entrada = { identidad: { clienteId: 'light-delay', mundoId: 'm1' }, personaId: 'p-orbital', duenoId: 'e1', idempotencia: 'charla-12345678', ahoraMs: 1, motivo: { tipo: 'mensaje-de-canal', origen: 'tercero' }, novedades, rol: 'Gerente', catalogo: [] };
    expect(EntradaDeDespertar.safeParse(entrada).success).toBe(true);
  });
});

describe('las instrucciones de la charla', () => {
  it('entran en el contrato del proveedor (si se pasan del límite, la persona nunca contesta)', () => {
    const entrada = { identidad: { clienteId: 'light-delay', mundoId: 'm1' }, personaId: 'p1', duenoId: 'e1', idempotencia: 'charla-12345678', ahoraMs: 1, motivo: { tipo: 'mensaje-del-dueno', origen: 'dueno' }, novedades: [{ origen: 'dueno', texto: 'hola' }], rol: 'Piloto', catalogo: [], instruccionesDelJuego: INSTRUCCIONES_DE_CHARLA };
    expect(EntradaDeDespertar.safeParse(entrada).success).toBe(true);
  });
});
