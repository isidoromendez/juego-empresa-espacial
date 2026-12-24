import { Evento, MAX_EVENTOS_REGISTRADOS_POR_PASADA, MAX_LARGO_DE_EVENTO } from '@light-delay/contrato';
import { EQUIPO_DE_PRUEBA, crearPartida } from '@light-delay/motor';
import { describe, expect, it } from 'vitest';
import { anexoDeEvento, anexosDeEventos, eventosDeReloj, eventosDeSalidas } from './eventos.js';
import type { EventoAgendado } from '@light-delay/motor';

const T0 = Date.parse('2026-12-23T12:00:00Z');
const base = crearPartida({ semilla: 1, ahoraMs: T0, duenoUid: 'u1', nombreEmpresa: 'X', rubro: 'y', equipoInicial: EQUIPO_DE_PRUEBA });
const nucleo = {
  ...base,
  mundo: { ...base.mundo, pedidos: { 'ped-1': { id: 'ped-1', empresaId: 'e-jugador', clienteId: 'e-selene', cliente: 'Selene Minerales', carga: 'Paneles solares', kg: 300, origen: 'tierra', destino: 'luna', pago: 39_000, venceMs: T0 + 1, estado: 'en-curso' } as const } },
};
const nave = Object.values(nucleo.mundo.activos)[0]!;

describe('el registro de eventos', () => {
  it('toma el tipo, la empresa y la entidad de los datos de la salida, sin conocer el tipo', () => {
    const [e] = eventosDeSalidas([{ tipo: 'pedido-entregado', datos: { empresaId: 'e-jugador', pedidoId: 'ped-1' } }], T0, nucleo);
    expect(e).toMatchObject({ tipo: 'pedido-entregado', empresaId: 'e-jugador', enMs: T0, entidad: { tipo: 'pedido', id: 'ped-1' } });
    expect(e!.texto).toBe('Pedido entregado: Paneles solares'); // el nombre sale del mundo, buscado por id
    expect(Evento.safeParse(e).success).toBe(true);
  });

  it('un tipo nuevo, con campos nuevos, se registra igual y sin tocar nada', () => {
    const [e] = eventosDeSalidas([{ tipo: 'satelite-en-orbita', datos: { empresaId: 'e-jugador', sateliteId: 's-9', estado: 'en-orbita' } }], T0, nucleo);
    expect(e).toMatchObject({ tipo: 'satelite-en-orbita', entidad: { tipo: 'satelite', id: 's-9' }, estado: 'en-orbita', texto: 'Satelite en orbita' });
  });

  it('el estado puede venir como `que`, y un id compuesto pasa a kebab', () => {
    const [e] = eventosDeSalidas([{ tipo: 'resolvio-un-miembro', datos: { empresaId: 'e-jugador', personaId: 'p-1', que: 'acepto-pedido', pedidoId: 'ped-1', activoId: nave.id } }], T0, nucleo);
    expect(e).toMatchObject({ estado: 'acepto-pedido', entidad: { tipo: 'pedido', id: 'ped-1' } }); // la persona es quien actúa, no la entidad
    const [f] = eventosDeSalidas([{ tipo: 'x', datos: { empresaId: 'e-jugador', avisoDeEmpleoId: 'av-1' } }], T0, nucleo);
    expect(f!.entidad).toEqual({ tipo: 'aviso-de-empleo', id: 'av-1' });
  });

  it('sin otra entidad, la entidad es la persona', () => {
    const [e] = eventosDeSalidas([{ tipo: 'candidato-nuevo', datos: { empresaId: 'e-jugador', avisoId: 'av-1', personaId: 'p-7' } }], T0, nucleo);
    expect(e!.entidad).toEqual({ tipo: 'aviso', id: 'av-1' });
    const [g] = eventosDeSalidas([{ tipo: 'candidato-nuevo', datos: { empresaId: 'e-jugador', personaId: 'p-7' } }], T0, nucleo);
    expect(g!.entidad).toEqual({ tipo: 'persona', id: 'p-7' });
  });

  it('si la salida trae su propio texto, ese es el texto (y se recorta al tope)', () => {
    const [e] = eventosDeSalidas([{ tipo: 'mensaje-de-iniciativa', datos: { empresaId: 'e-jugador', canalId: 'c-1', texto: 'Hola, tengo un pedido.' } }], T0, nucleo);
    expect(e!.texto).toBe('Hola, tengo un pedido.');
    const [largo] = eventosDeSalidas([{ tipo: 'parte-de-miembro', datos: { empresaId: 'e-jugador', texto: 'a'.repeat(1000) } }], T0, nucleo);
    expect(largo!.texto).toHaveLength(MAX_LARGO_DE_EVENTO);
  });

  it('lo que no tiene empresa o no pasa el contrato no se registra, y el resto sigue', () => {
    const r = eventosDeSalidas(
      [
        { tipo: 'resumen-de-ausencia', datos: { resumen: [] } },
        { tipo: 'movimientos' },
        { tipo: 'tipo-con-un-nombre-larguisimo-que-no-entra-en-la-etiqueta', datos: { empresaId: 'e-jugador' } },
        { tipo: 'caja-baja', datos: { empresaId: 'e-jugador', caja: 10 } },
      ],
      T0,
      nucleo,
    );
    expect(r.map((e) => e.tipo)).toEqual(['caja-baja']);
  });

  it('los ids son únicos dentro de una pasada y llevan el instante', () => {
    const r = eventosDeSalidas([1, 2, 3].map(() => ({ tipo: 'pedido-nuevo', datos: { empresaId: 'e-jugador', pedidoId: 'ped-1' } })), T0, nucleo);
    expect(new Set(r.map((e) => e.id)).size).toBe(3);
    expect(r[0]!.id.startsWith(`${T0}-`)).toBe(true);
  });

  it('hay un tope de eventos por pasada', () => {
    const muchas = Array.from({ length: MAX_EVENTOS_REGISTRADOS_POR_PASADA + 50 }, () => ({ tipo: 'sueldo', datos: { empresaId: 'e-jugador' } }));
    expect(eventosDeSalidas(muchas, T0, nucleo)).toHaveLength(MAX_EVENTOS_REGISTRADOS_POR_PASADA);
  });

  it('el anexo va a `eventos/{id}` con el instante a la vista para la poda', () => {
    const [a] = anexosDeEventos([{ tipo: 'pedido-nuevo', datos: { empresaId: 'e-jugador', pedidoId: 'ped-1' } }], T0, nucleo);
    expect(a!.ruta).toMatch(/^eventos\/\d+-000-pedido-nuevo$/);
    expect(a!.datos).toMatchObject({ enMs: T0, empresaId: 'e-jugador', tipo: 'pedido-nuevo' });
    expect(anexoDeEvento(eventosDeSalidas([{ tipo: 'caja-baja', datos: { empresaId: 'e-jugador' } }], T0, nucleo)[0]!).ruta).toContain('caja-baja');
  });

  describe('el reloj del mundo', () => {
    const agendado = (tipo: string, en: number, datos: unknown): EventoAgendado => ({ id: `ev-${tipo}`, orden: 1, en, tipo, datos }) as EventoAgendado;

    it('lo que pasó en la agenda se registra a la hora agendada, con la empresa de su activo y sin conocer el tipo', () => {
      const [e] = eventosDeReloj([agendado('regreso-de-nave', T0 - 5000, { activoId: nave.id })], nucleo);
      expect(e).toMatchObject({ tipo: 'regreso-de-nave', empresaId: nave.empresaId, enMs: T0 - 5000, entidad: { tipo: 'activo', id: nave.id } });
      expect(e!.texto).toContain('Regreso de nave');
      expect(Evento.safeParse(e).success).toBe(true);
    });

    it('un pedido da la empresa del pedido, y un tipo nuevo se registra igual', () => {
      const [e] = eventosDeReloj([agendado('cometa-pasa', T0, { pedidoId: 'ped-1' })], nucleo);
      expect(e).toMatchObject({ tipo: 'cometa-pasa', empresaId: 'e-jugador', entidad: { tipo: 'pedido', id: 'ped-1' } });
    });

    it('los despertadores de un miembro y lo que no es de una empresa no se registran', () => {
      expect(eventosDeReloj([agendado('parte-del-miembro', T0, { personaId: 'p-orbital', empresaId: 'e-jugador' }), agendado('clima', T0, {})], nucleo)).toEqual([]);
    });

    it('los ids no chocan con los de las salidas del mismo instante ni entre sí', () => {
      const delReloj = eventosDeReloj([agendado('pago-sueldos', T0, { empresaId: 'e-jugador' }), agendado('pago-sueldos', T0, { empresaId: 'e-jugador' })], nucleo);
      const salidas = eventosDeSalidas([{ tipo: 'pago-sueldos', datos: { empresaId: 'e-jugador' } }], T0, nucleo);
      expect(new Set([...delReloj, ...salidas].map((e) => e.id)).size).toBe(3);
    });
  });
});
