import { describe, expect, it } from 'vitest';
import type { AvisoPush, BandejaDeSalida, Dispositivo, ItemDeSalida, Notificador, RegistroDeAvisos, ResultadoDeEnvio } from '../puertos/avisos.js';
import { INTERVALO_ENTRE_EMERGENCIAS_MS, TOPE_DE_EMERGENCIAS_POR_DIA, INTERVALO_ENTRE_AVISOS_MS, TOPE_DE_AVISOS_POR_DIA, avisoDeLote, barridoDeAvisos, despacharCola, enSilencio, novedadDeItem, partesLocales, recortar } from './avisos.js';

/** Registro con el tope diario y el intervalo como los aplica Firestore. */
class RegistroFalso implements RegistroDeAvisos {
  quitados: string[] = [];
  enviadosHoy = 0;
  ultimoMs = 0;
  constructor(private readonly disp: Dispositivo[] = [{ id: 'd1', token: 'T1' }], private readonly zona: string | null = 'America/Argentina/Buenos_Aires') {}
  async dispositivos() { return this.disp; }
  async quitar(_u: string, id: string) { this.quitados.push(id); }
  async zonaHoraria() { return this.zona; }
  emergenciasHoy = 0;
  ultimaEmergenciaMs = 0;
  async reservarEmergencia(_u: string, _d: string, ahoraMs: number, limite: number, intervaloMs: number) {
    if (this.emergenciasHoy >= limite) return 'tope' as const;
    if (ahoraMs - this.ultimaEmergenciaMs < intervaloMs) return 'espera' as const;
    this.emergenciasHoy++;
    this.ultimaEmergenciaMs = ahoraMs;
    return 'reservado' as const;
  }
  async reservar(_u: string, _d: string, ahoraMs: number, limite: number, intervaloMs: number) {
    if (this.enviadosHoy >= limite) return 'tope' as const;
    if (ahoraMs - this.ultimoMs < intervaloMs) return 'espera' as const;
    this.enviadosHoy++;
    this.ultimoMs = ahoraMs;
    return 'reservado' as const;
  }
}
class NotificadorFalso implements Notificador {
  enviados: { tokens: readonly string[]; aviso: AvisoPush }[] = [];
  constructor(private readonly invalidos: string[] = [], private readonly acepta = true) {}
  async enviar(tokens: readonly string[], aviso: AvisoPush): Promise<ResultadoDeEnvio> {
    this.enviados.push({ tokens, aviso });
    return { invalidos: this.invalidos, aceptados: this.acepta ? tokens.length - this.invalidos.length : 0, errores: this.acepta ? [] : ['messaging/internal-error'] };
  }
}
interface Fila extends ItemDeSalida {
  despachado: boolean;
  reclamado: boolean;
  resultado?: string;
}
/** La cola en memoria, con la misma regla que la de Firestore: reclamar toma lo que ya vale y no está tomado. */
class BandejaFalsa implements BandejaDeSalida {
  filas: Fila[] = [];
  aperturaMs = 0;
  enCola = false;
  private n = 0;
  agregar(tipo: string, datos: Record<string, unknown> | null = null, avisarDesdeMs = 1): void {
    this.filas.push({ id: `i${++this.n}`, tipo, datos, avisarDesdeMs, despachado: false, reclamado: false });
    this.enCola = true;
  }
  async reclamar(_m: string, ahoraMs: number) {
    const tomar = this.filas.filter((f) => !f.despachado && !f.reclamado && f.avisarDesdeMs <= ahoraMs);
    for (const f of tomar) f.reclamado = true;
    return tomar.map(({ id, tipo, datos, avisarDesdeMs }) => ({ id, tipo, datos, avisarDesdeMs }));
  }
  async cerrar(_m: string, ids: readonly string[], resultado: string) {
    for (const f of this.filas) if (ids.includes(f.id)) Object.assign(f, { despachado: true, reclamado: false, resultado });
  }
  async liberar(_m: string, ids: readonly string[]) {
    for (const f of this.filas) if (ids.includes(f.id)) f.reclamado = false;
  }
  async ultimaAperturaMs() { return this.aperturaMs; }
  async cerrarColaSiVacia() { if (this.filas.every((f) => f.despachado)) this.enCola = false; }
  async mundosConAvisosEnCola() { return this.enCola ? ['m-u1'] : []; }
  pendientes() { return this.filas.filter((f) => !f.despachado); }
}

/** 15:00 en Buenos Aires = 18:00 UTC. */
const TARDE = Date.parse('2026-12-13T18:00:00Z');
/** 02:00 en Buenos Aires = 05:00 UTC. */
const MADRUGADA = Date.parse('2026-12-13T05:00:00Z');
const MIN = 60_000;
const armar = (disp?: Dispositivo[], zona?: string | null) => {
  const registro = new RegistroFalso(disp, zona);
  const notificador = new NotificadorFalso();
  const bandeja = new BandejaFalsa();
  return { registro, notificador, bandeja, deps: { registro, notificador, bandeja } };
};
const decision = { nombre: 'Tomás Aguirre', motivo: 'pedido' };

describe('qué avisa', () => {
  it('avisa lo importante: decisión, caja baja, mensajes, candidatos y pedidos', () => {
    for (const tipo of ['caja-baja', 'mensaje-de-persona', 'candidato-nuevo', 'pedido-nuevo', 'pedido-entregado', 'consulta-de-miembro']) {
      expect(novedadDeItem({ tipo, datos: null }), tipo).not.toBeNull();
    }
    expect(novedadDeItem({ tipo: 'movimientos', datos: null })).toBeNull();
    expect(novedadDeItem({ tipo: 'nave-de-regreso', datos: null })).toBeNull();
    expect(novedadDeItem({ tipo: 'resolvio-un-miembro', datos: { nombre: 'Tomás Aguirre' } })).toBeNull(); // los informativos no suenan: van al parte (paso 3)
    expect(novedadDeItem({ tipo: 'consulta-de-miembro', datos: { nombre: 'Tomás Aguirre', motivo: 'pedido' } })).toMatchObject({ titulo: 'Tomás Aguirre te consulta' });
  });

  it('un mensaje dice quién escribió y un recorte de lo que dijo', () => {
    const n = novedadDeItem({ tipo: 'mensaje-de-persona', datos: { nombre: 'Marina', texto: 'x'.repeat(300) } })!;
    expect(n.titulo).toBe('Marina te escribió');
    expect(n.texto.length).toBeLessThanOrEqual(110);
    expect(recortar('corto')).toBe('corto');
  });
});

describe('una sola notificación con varias novedades', () => {
  it('con una novedad, es esa novedad', () => {
    const a = avisoDeLote([{ tipo: 'consulta-de-miembro', datos: decision }], TARDE);
    expect(a.titulo).toBe('Tomás Aguirre te consulta');
    expect(a.texto).toContain('un pedido');
    expect(a.enlace).toBe('/?pestana=operaciones');
  });

  it('con varias, un resumen; las repetidas se cuentan y cada notificación tiene su etiqueta', () => {
    const items = [
      { tipo: 'consulta-de-miembro', datos: decision },
      { tipo: 'candidato-nuevo', datos: null },
      { tipo: 'candidato-nuevo', datos: null },
      { tipo: 'candidato-nuevo', datos: null },
      { tipo: 'mensaje-de-persona', datos: { nombre: 'Marina', texto: 'Hola' } },
    ];
    const a = avisoDeLote(items, TARDE);
    expect(a.titulo).toBe('5 novedades en tu empresa');
    expect(a.texto).toContain('Candidato nuevo ×3');
    expect(a.texto).toContain('Marina te escribió');
    expect(a.enlace).toBe('/?pestana=hoy');
    expect(avisoDeLote(items, TARDE + 1).etiqueta).not.toBe(a.etiqueta);
  });

  it('si todas llevan al mismo lugar, el toque va ahí', () => {
    const a = avisoDeLote([{ tipo: 'candidato-nuevo', datos: null }, { tipo: 'candidato-nuevo', datos: null }], TARDE);
    expect(a.enlace).toBe('/?pestana=canales');
  });
});

describe('la escala de prioridades', () => {
  it('lo informativo no suena aunque el tipo suela avisar; lo desconocido tampoco', () => {
    expect(novedadDeItem({ tipo: 'consulta-de-miembro', datos: { prioridad: 'informativo' } })).toBeNull();
    expect(novedadDeItem({ tipo: 'tipo-que-no-existe', datos: null })).toBeNull();
    expect(novedadDeItem({ tipo: 'consulta-de-miembro', datos: { prioridad: 'urgente', nombre: 'Tomás' } })).not.toBeNull();
  });

  it('en una notificación con varias novedades, lo más urgente va primero', () => {
    const aviso = avisoDeLote([{ tipo: 'pedido-nuevo', datos: null }, { tipo: 'caja-baja', datos: null }], TARDE);
    expect(aviso.texto.startsWith('Caja baja')).toBe(true);
  });

  it('una emergencia sale de madrugada, sola, y no gasta el tope del día', async () => {
    const { deps, notificador, bandeja, registro } = armar();
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', motivo: 'nave', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
    bandeja.agregar('pedido-nuevo');
    const r = await despacharCola(deps, 'm-u1', MADRUGADA);
    expect(r.resultado).toBe('enviado');
    expect(notificador.enviados).toHaveLength(1); // solo la emergencia
    expect(notificador.enviados[0]!.aviso.titulo).toBe('Tomás Aguirre te consulta');
    expect(registro.enviadosHoy).toBe(0);
    expect(bandeja.pendientes().map((f) => f.tipo)).toEqual(['pedido-nuevo']); // lo demás espera el fin del silencio
    const dia = await despacharCola(deps, 'm-u1', MADRUGADA + 7 * 60 * MIN);
    expect(dia.resultado).toBe('enviado');
    expect(notificador.enviados).toHaveLength(2);
  });

  it('una emergencia sale aunque ya se haya llegado al tope del día', async () => {
    const { deps, notificador, bandeja, registro } = armar();
    registro.enviadosHoy = TOPE_DE_AVISOS_POR_DIA;
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
    expect((await despacharCola(deps, 'm-u1', TARDE)).resultado).toBe('enviado');
    expect(notificador.enviados).toHaveLength(1);
  });

  it('una emergencia sin un motivo verdadero se frena: baja a urgente y respeta el silencio', async () => {
    const { deps, notificador, bandeja, registro } = armar();
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'me-aburro' });
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia' });
    expect((await despacharCola(deps, 'm-u1', MADRUGADA)).resultado).toBe('silencio');
    expect(notificador.enviados).toHaveLength(0);
    expect(registro.emergenciasHoy).toBe(0);
    expect((await despacharCola(deps, 'm-u1', MADRUGADA + 7 * 60 * MIN)).resultado).toBe('enviado'); // sale con el día, como cualquier urgente
  });

  it('las emergencias tienen su propio tope por día: pasadas las 3, bajan a urgente', async () => {
    const { deps, notificador, bandeja, registro } = armar();
    for (let i = 0; i < TOPE_DE_EMERGENCIAS_POR_DIA; i++) {
      bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
      expect((await despacharCola(deps, 'm-u1', MADRUGADA + i * (INTERVALO_ENTRE_EMERGENCIAS_MS + MIN))).resultado).toBe('enviado');
    }
    expect(notificador.enviados).toHaveLength(TOPE_DE_EMERGENCIAS_POR_DIA);
    expect(registro.emergenciasHoy).toBe(TOPE_DE_EMERGENCIAS_POR_DIA);
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
    expect((await despacharCola(deps, 'm-u1', MADRUGADA + 5 * 60 * MIN)).resultado).toBe('silencio'); // la cuarta ya no pasa el silencio
    expect(notificador.enviados).toHaveLength(TOPE_DE_EMERGENCIAS_POR_DIA);
  });

  it('dos emergencias seguidas: la segunda espera el intervalo de 30 minutos, bajada a urgente', async () => {
    const { deps, notificador, bandeja } = armar();
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
    expect((await despacharCola(deps, 'm-u1', MADRUGADA)).resultado).toBe('enviado');
    bandeja.agregar('consulta-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'emergencia', emergenciaPor: 'nave-en-peligro' });
    expect((await despacharCola(deps, 'm-u1', MADRUGADA + 5 * MIN)).resultado).toBe('silencio');
    expect(notificador.enviados).toHaveLength(1);
  });

  it('lo informativo en la cola se descarta sin avisar', async () => {
    const { deps, notificador, bandeja } = armar();
    bandeja.agregar('parte-de-miembro', { nombre: 'Tomás Aguirre', prioridad: 'informativo' });
    expect((await despacharCola(deps, 'm-u1', TARDE)).resultado).toBe('no-avisa');
    expect(notificador.enviados).toHaveLength(0);
  });
});

describe('la cola de avisos', () => {
  it('lo que se acumuló sale junto, en una notificación, y no queda nada en cola', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision);
    t.bandeja.agregar('mensaje-de-persona', { nombre: 'Marina', texto: 'Jefe, despegamos' });
    t.bandeja.agregar('candidato-nuevo');
    expect((await despacharCola(t.deps, 'm-u1', TARDE)).resultado).toBe('enviado');
    expect(t.notificador.enviados).toHaveLength(1);
    expect(t.notificador.enviados[0]!.aviso.titulo).toBe('3 novedades en tu empresa');
    expect(t.notificador.enviados[0]!.tokens).toEqual(['T1']);
    expect(t.bandeja.pendientes()).toHaveLength(0);
    expect(t.bandeja.enCola).toBe(false);
  });

  it('un disparo repetido sobre lo ya tomado o enviado no manda de nuevo', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision);
    await despacharCola(t.deps, 'm-u1', TARDE);
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 20 * MIN)).resultado).toBe('sin-pendientes');
    expect(t.notificador.enviados).toHaveLength(1);
  });

  it('de noche no manda y no pierde nada: sale en el primer barrido después del silencio', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision);
    t.bandeja.agregar('candidato-nuevo');
    expect((await despacharCola(t.deps, 'm-u1', MADRUGADA)).resultado).toBe('silencio');
    expect(t.notificador.enviados).toHaveLength(0);
    expect(t.bandeja.pendientes()).toHaveLength(2);
    expect(t.bandeja.enCola).toBe(true);
    const MANANA = Date.parse('2026-12-13T11:10:00Z'); // 08:10 en Buenos Aires
    expect(await barridoDeAvisos(t.deps, MANANA)).toMatchObject({ mundos: 1, enviados: 1 });
    expect(t.notificador.enviados).toHaveLength(1);
    expect(t.notificador.enviados[0]!.aviso.titulo).toBe('2 novedades en tu empresa');
  });

  it('entre una notificación y la siguiente pasa un intervalo; lo que llega en el medio se junta', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision);
    await despacharCola(t.deps, 'm-u1', TARDE);
    t.bandeja.agregar('pedido-nuevo');
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 2 * MIN)).resultado).toBe('espera');
    t.bandeja.agregar('candidato-nuevo');
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 3 * MIN)).resultado).toBe('espera');
    expect(t.notificador.enviados).toHaveLength(1);
    expect((await despacharCola(t.deps, 'm-u1', TARDE + INTERVALO_ENTRE_AVISOS_MS)).resultado).toBe('enviado');
    expect(t.notificador.enviados).toHaveLength(2);
    expect(t.notificador.enviados[1]!.aviso.titulo).toBe('2 novedades en tu empresa');
  });

  it('respeta el tope diario y lo que sobra espera al día siguiente', async () => {
    const t = armar();
    for (let i = 0; i < TOPE_DE_AVISOS_POR_DIA; i++) {
      t.bandeja.agregar('pedido-nuevo');
      expect((await despacharCola(t.deps, 'm-u1', TARDE + i * INTERVALO_ENTRE_AVISOS_MS)).resultado).toBe('enviado');
    }
    t.bandeja.agregar('consulta-de-miembro', decision);
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 6 * INTERVALO_ENTRE_AVISOS_MS)).resultado).toBe('tope');
    expect(t.notificador.enviados).toHaveLength(TOPE_DE_AVISOS_POR_DIA);
    expect(t.bandeja.pendientes()).toHaveLength(1);
  });

  it('un mensaje que todavía está viajando no se avisa hasta que llega', async () => {
    const t = armar();
    t.bandeja.agregar('mensaje-de-persona', { nombre: 'Marina', texto: 'Llegamos' }, TARDE + 40 * MIN);
    expect((await despacharCola(t.deps, 'm-u1', TARDE)).resultado).toBe('sin-pendientes');
    expect(t.bandeja.enCola).toBe(true);
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 41 * MIN)).resultado).toBe('enviado');
    expect(t.notificador.enviados[0]!.aviso.titulo).toBe('Marina te escribió');
  });

  it('lo que la persona ya vio al abrir la app no se avisa', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision, TARDE - 5 * MIN);
    t.bandeja.agregar('candidato-nuevo', null, TARDE + 1 * MIN);
    t.bandeja.aperturaMs = TARDE;
    expect((await despacharCola(t.deps, 'm-u1', TARDE + 2 * MIN)).resultado).toBe('enviado');
    expect(t.notificador.enviados[0]!.aviso.titulo).toBe('Candidato nuevo');
    expect(t.bandeja.filas[0]!.resultado).toBe('visto');
  });

  it('lo que no es aviso (historia) se descarta sin avisar', async () => {
    const t = armar();
    t.bandeja.agregar('movimientos');
    expect((await despacharCola(t.deps, 'm-u1', TARDE)).resultado).toBe('no-avisa');
    expect(t.notificador.enviados).toHaveLength(0);
    expect(t.bandeja.filas[0]!.resultado).toBe('no-avisa');
  });

  it('sin dispositivos no queda cola eterna', async () => {
    const t = armar([]);
    t.bandeja.agregar('consulta-de-miembro', decision);
    expect((await despacharCola(t.deps, 'm-u1', TARDE)).resultado).toBe('sin-dispositivos');
    expect(t.bandeja.pendientes()).toHaveLength(0);
  });

  it('borra los tokens inválidos y registra si FCM no aceptó ninguno', async () => {
    const t1 = armar([{ id: 'd1', token: 'T1' }, { id: 'd2', token: 'T2' }]);
    const n1 = new NotificadorFalso(['T2']);
    t1.bandeja.agregar('consulta-de-miembro', decision);
    await despacharCola({ ...t1.deps, notificador: n1 }, 'm-u1', TARDE);
    expect(t1.registro.quitados).toEqual(['d2']);

    const t2 = armar();
    t2.bandeja.agregar('consulta-de-miembro', decision);
    expect((await despacharCola({ ...t2.deps, notificador: new NotificadorFalso([], false) }, 'm-u1', TARDE)).resultado).toBe('fallo-fcm');
    expect(t2.bandeja.filas[0]!.resultado).toBe('fallo-fcm');
  });

  it('el silencio usa la hora de la persona y una zona rara cae a la de Buenos Aires', async () => {
    expect(partesLocales(TARDE, 'America/Argentina/Buenos_Aires').hora).toBe(15);
    expect(enSilencio(23)).toBe(true);
    expect(enSilencio(7)).toBe(true);
    expect(enSilencio(8)).toBe(false);
    const t = armar([{ id: 'd', token: 'T' }], 'Marte/Olimpo');
    t.bandeja.agregar('consulta-de-miembro', decision);
    expect((await despacharCola(t.deps, 'm-u1', TARDE)).resultado).toBe('enviado');
  });

  it('un mundo que no es de una persona no avisa', async () => {
    const t = armar();
    t.bandeja.agregar('consulta-de-miembro', decision);
    expect((await despacharCola(t.deps, 'otro', TARDE)).resultado).toBe('no-avisa');
    expect(t.notificador.enviados).toHaveLength(0);
  });
});
