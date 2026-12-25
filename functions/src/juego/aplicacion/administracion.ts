/**
 * Consultas de solo lectura para administradores (idea 10, primera rebanada). Se llama desde la función `administracion`.
 * Quien consulta tiene que ser un administrador: su mail, verificado por Google, está en la lista que se carga a mano.
 * Cada consulta queda registrada (también las que se niegan). No modifica nada del mundo.
 */
import { ConsultaAdmin, type MiembroAdmin, type RespuestaAdmin } from '@light-delay/modelo';
import { MAX_MUNDOS_EN_LA_LISTA } from '@light-delay/contrato';
import { despertadoresDe, migrar, type Nucleo } from '@light-delay/motor';
import type { BandejaDeEventos } from '../puertos/bandejaDeEventos.js';
import type { PuertoDeAdministracion } from '../puertos/administracion.js';
import type { RepositorioMundo } from '../puertos/repositorioMundo.js';
import { ErrorDeComando } from './ejecutarComando.js';

const MAX_MIEMBROS_CON_ENTRADAS = 200;

/** Quién llama, según lo que dice su token de Firebase Auth. */
export interface QuienConsulta {
  readonly uid: string | undefined;
  readonly email: string | undefined;
  readonly emailVerificado: boolean;
  /** Con qué se ingresó (`google.com`, `password`…). Solo vale el ingreso con Google, que verifica el mail. */
  readonly proveedor: string | undefined;
}

export interface DependenciasDeAdministracion {
  readonly reloj: { ahora(): Date };
  readonly repositorio: RepositorioMundo;
  readonly administracion: PuertoDeAdministracion;
  readonly bandeja?: Pick<BandejaDeEventos, 'miembrosConEntradasSinVer'>;
}

export async function consultarAdministracion(deps: DependenciasDeAdministracion, quien: QuienConsulta, pedido: unknown): Promise<RespuestaAdmin> {
  if (!quien.uid) throw new ErrorDeComando('no-autenticado', 'Tenés que ingresar.');
  const email = (quien.email ?? '').trim().toLowerCase();
  const enMs = deps.reloj.ahora().getTime();
  const parseado = ConsultaAdmin.safeParse(pedido);
  const sesionValida = email !== '' && quien.emailVerificado && quien.proveedor === 'google.com';
  const permitida = sesionValida && (await deps.administracion.esAdministrador(email));
  await deps.administracion.registrar({ enMs, email: email || '(sin mail)', uid: quien.uid, consulta: parseado.success ? parseado.data : '(consulta inválida)', permitida }).catch(() => undefined);
  if (!permitida) throw new ErrorDeComando('no-permitido', 'Esta cuenta no es de administración.');
  if (!parseado.success) throw new ErrorDeComando('pedido-invalido', 'Consulta inválida.');
  const consulta = parseado.data;
  if (consulta.tipo === 'mundos') return { tipo: 'mundos', mundos: [...(await deps.administracion.listarMundos(MAX_MUNDOS_EN_LA_LISTA))] };
  const guardado = await deps.repositorio.transaccion(consulta.mundoId, (tx) => tx.leerNucleo());
  if (!guardado) throw new ErrorDeComando('sin-partida', 'Ese mundo no existe.');
  const nucleo = migrar(guardado.guardado);
  const conEntradas = new Set(await (deps.bandeja?.miembrosConEntradasSinVer(consulta.mundoId, MAX_MIEMBROS_CON_ENTRADAS) ?? Promise.resolve([])).catch(() => []));
  return { tipo: 'miembros', mundoId: consulta.mundoId, ahoraMs: enMs, avanzadoHastaMs: nucleo.avanzadoHasta, miembros: [...miembrosDe(nucleo, conEntradas)] };
}

/** Los miembros de las empresas del mundo (no los candidatos), con lo que tienen pendiente. */
export function miembrosDe(nucleo: Nucleo, conEntradas: ReadonlySet<string>): readonly MiembroAdmin[] {
  return Object.values(nucleo.mundo.personas)
    .filter((p) => p.empresaId && !p.candidatura)
    .map((p) => {
      const vencido = nucleo.mundo.despertadores?.[p.id];
      return {
        id: p.id,
        nombre: p.nombre,
        ...(p.puesto ? { puesto: p.puesto } : {}),
        despertadoresPendientes: despertadoresDe(nucleo, p.id)
          .map((e) => {
            const d = (e.datos ?? {}) as { nota?: string; tambien?: readonly { pedidaMs: number; nota: string }[] };
            return { enMs: e.en, ...(d.nota ? { nota: d.nota } : {}), tambien: [...(d.tambien ?? [])] };
          })
          .sort((a, b) => a.enMs - b.enMs),
        ...(vencido ? { despertadorVencido: { hastaMs: vencido.hastaMs, ...(vencido.nota ? { nota: vencido.nota } : {}) } } : {}),
        entradasSinVer: conEntradas.has(p.id),
      };
    });
}
