/**
 * Topes duros de seguridad y de crecimiento: **todos juntos, en un solo lugar** (decidido por Isidoro, 19/12/2026).
 * Están escritos en el código a propósito: la IA no los puede cambiar ni saltar. Incluyen los límites de tamaño,
 * los plazos de poda y los topes de uso. Un test falla si aparece uno fuera de este archivo.
 * Los valores de comportamiento de una persona (cuánto gasta, cada cuánto reporta) NO van acá: son datos de la persona.
 */

export const HORA_MS = 3_600_000;
export const DIA_MS = 24 * HORA_MS;

// Topes nuevos del proveedor de personas (docs/arquitectura-miembros-y-modelos.md, secciones 20 y 21). (propuesta)
/** Largo máximo de un texto que entra al proveedor en un despertar. */
/** Lo máximo que se puede pedir de la caja en una sola propuesta de gasto (quién puede pedirla lo decide su puesto, no el motor). */
export const MAX_GASTO_POR_PROPUESTA = 10_000;

export const MAX_LARGO_DE_NOVEDAD = 2000;
/** Cantidad máxima de novedades en un solo despertar. */
export const MAX_NOVEDADES_POR_DESPERTAR = 20;
/** Cantidad máxima de funciones que puede traer un catálogo. */
export const MAX_FUNCIONES_EN_CATALOGO = 60;
/** Despertares por persona por hora: corta las cascadas. */
export const MAX_DESPERTARES_POR_PERSONA_POR_HORA = 12;
/** Hasta cuántos días adelante puede pedir una persona que la despierten de nuevo. */
export const MAX_ADELANTO_DE_DESPERTADOR_DIAS = 90;
/** Cuántos despertadores propios puede tener pendientes un miembro. */
export const MAX_DESPERTADORES_PENDIENTES_POR_MIEMBRO = 3;
/** Cuántas tareas más se le pueden sumar a un mismo despertador (el calendario las junta en el más cercano cuando no hay lugar para otro). */
export const MAX_TAREAS_SUMADAS_POR_DESPERTADOR = 5;
/** Separación mínima entre dos despertadores del mismo miembro. */
export const MIN_SEPARACION_DE_DESPERTADORES_MS = 10 * 60_000;
/** A cuántos miembros, como máximo, se despierta por un mensaje en el canal de la empresa. */
/** Cuántas veces más se le pide al modelo si su respuesta no pasa el esquema (una clave mal escrita, por ejemplo), antes de dar la salida por perdida. */
export const MAX_REINTENTOS_POR_SALIDA_INVALIDA = 1;
export const MAX_RESPONDEDORES_POR_MENSAJE_DE_CANAL = 3;
/** Cuántas rondas de "fulano le contesta a mengano" siguen a un mensaje del jefe en el canal de la empresa (sin contar la del jefe). */
export const MAX_RONDAS_ENTRE_MIEMBROS_POR_MENSAJE_DE_CANAL = 2;
/** Cuántos miembros se despiertan, en total, por un mensaje del jefe en el canal de la empresa (contando las rondas entre ellos). */
export const MAX_DESPERTADOS_POR_MENSAJE_DE_CANAL = 6;
/** Cuántos mensajes sin leer del canal de la empresa ve un miembro al despertarse (los últimos). */
export const MAX_MENSAJES_SIN_LEER_POR_DESPERTAR = 30;
/** Largo máximo de los argumentos de una acción propuesta, ya convertidos a texto. */
export const MAX_LARGO_DE_ARGUMENTOS = 2000;
/** Cantidad máxima de hechos claros (acierto, error, dudoso) que entran al historial de una persona en una sola llamada. */
export const MAX_HECHOS_POR_EVOLUCION = 50;
/** Cuántos hechos del mundo esperan, como máximo, a que se los lleve al historial de cada persona (el resto se descarta, el más viejo primero). */
export const MAX_HECHOS_PENDIENTES = 100;
/** Cuántas altas de personas (nuevas, o relaciones nuevas) pueden esperar en el mundo hasta que se lleven al proveedor. */
export const MAX_ALTAS_PENDIENTES = 100;
/** Cuánto se guarda el registro de despertares y de acciones propuestas, para auditar. */
export const GUARDAR_REGISTRO_DE_DESPERTARES_DIAS = 30;
/** Cuánto se guarda la clave de idempotencia de un despertar. */
export const GUARDAR_IDEMPOTENCIA_DE_DESPERTARES_DIAS = 30;
/** Cuánto se archiva una persona terminada antes de borrarla. */
export const GUARDAR_PERSONA_TERMINADA_DIAS = 90;
/** Cuánto espera un candidato que nadie contrató (sin trato con ninguna empresa) antes de darse de baja. */
export const GUARDAR_CANDIDATO_SIN_CONTRATAR_DIAS = 30;
/** Cuánto se guarda un mensaje de canal ya entregado. */
export const GUARDAR_MENSAJES_ENTREGADOS_DIAS = 30;
/** Cuánto se guarda un respaldo lógico de una migración. */
export const GUARDAR_RESPALDOS_DIAS = 30;


// Movidos desde el código existente, sin cambiar su valor.
/** (propuesta) Lo más que se aplica de una sola lectura. */
export const MAX_PROPUESTAS_POR_LECTURA = 3;
export const MAX_LECTURAS_POR_MUNDO_Y_PASADA = 2;
/** (propuesta) Topes para que el documento del mundo no crezca sin límite y el contexto de la IA no se infle. */
export const MAX_DATOS_POR_MIEMBRO = 40;
export const MAX_LARGO_DEL_TEXTO = 300;
export const MAX_CLAVES_DE_ESTRUCTURA = 8;
/** (propuesta) Topes para que el mundo, que vive en un solo documento, no crezca sin límite. */
export const MAX_TOTALES = 40;
export const MAX_POR_SUJETO = 60;
export const MAX_RECIENTES = 10;
export const MAX_LARGO_DE_ETIQUETA = 40;
/** Máximo de pago que se puede fijar como umbral (propuesta): lo que ningún pedido supera por mucho. */
export const PAGO_MAXIMO_FIJABLE = 1_000_000;
/** (propuesta) Lo más que puede valer un umbral de monto puesto por una postura: nunca más que esto, diga lo que diga la IA. */
export const LIMITE_DURO_DE_UMBRAL = 100_000;
/** (propuesta) Topes para que la memoria no se llene de posturas y el catálogo no se multiplique. */
export const MAX_POSTURAS_POR_MIEMBRO = 12;
export const MAX_FAMILIAS = 8;
export const VIGENCIA_MAXIMA_MS = 90 * 24 * 3_600_000;
/** (propuesta) Cuánto se guarda una decisión ya resuelta antes de podarla: 30 días desde su plazo. */
export const PODA_DE_DECISIONES_MS = 30 * 86_400_000;
/** (propuesta) Cuánto se guarda un pedido que ya terminó (vencido o entregado) antes de podarlo: 30 días. */
export const PODA_DE_PEDIDOS_MS = 30 * 86_400_000;
/** (propuesta) Los ítems ya despachados de la bandeja de salida se guardan 30 días. */
export const GUARDAR_SALIDA_DIAS = 30;
/** (propuesta) Los anexos (historia de movimientos y usos de la IA) se guardan 90 días. */
export const GUARDAR_ANEXOS_DIAS = 90;
/** Los registros de comandos (idempotencia) se guardan 30 días: un reintento legítimo ocurre en segundos o minutos. */
export const GUARDAR_COMANDOS_DIAS = 30;
export const TOPE_POR_PASADA = 50;
/** (propuesta) Cuántos casos distintos como máximo: lo que pasa de acá no se guarda hasta que se procese la bandeja. */
export const MAX_CASOS_EN_BANDEJA = 300;

/** Cuántos despertares de gerente se hacen por mundo y por pasada del segundo plano (el resto espera a la próxima). */
export const MAX_DESPERTARES_DE_GERENTE_POR_PASADA = 3;

/** (propuesta, bandeja de eventos, sección 23) El registro de eventos se guarda 7 días (decidido por Isidoro, 20/12/2026). */
export const GUARDAR_EVENTOS_DIAS = 7;
/** Cuántos días se guarda la actividad que ve el dueño en la app (caja, ingresos y gastos, hechos de los miembros). */
export const GUARDAR_ACTIVIDAD_DIAS = 60;
/** (propuesta) Cuántos eventos se registran como máximo en una sola pasada del avance (el resto se descarta; el mundo sigue igual). */
export const MAX_EVENTOS_REGISTRADOS_POR_PASADA = 200;
/** (propuesta, a calibrar en la etapa 7) Desde qué puntaje del clasificador un evento le importa a un interés. */
export const UMBRAL_DE_CLASIFICACION = 0.65;
/** (propuesta) Cuánto vale lo que se guardó de una clasificación por tipo de evento, como red por si algo no la invalidó: 6 horas. */
export const GUARDAR_CACHE_DE_CLASIFICACION_MS = 6 * HORA_MS;
/** (propuesta) Si el clasificador falla, un evento se reintenta en las pasadas siguientes hasta esta edad; pasada, se da por enrutado y la falla queda en el registro: 1 hora. */
export const MAX_ESPERA_DE_ENRUTAMIENTO_MS = HORA_MS;
/** (propuesta) Cuántas entradas nuevas puede recibir un miembro en su bandeja por pasada del enrutador (el resto se descarta y queda anotado). */
export const MAX_ENTRADAS_POR_MIEMBRO_POR_PASADA = 20;
/** (propuesta) Cuántos intereses se anotan en una misma entrada de bandeja (los que calzaron con ese evento). */
export const MAX_INTERESES_EN_UNA_ENTRADA = 5;
/** (propuesta) Cuántos puntajes se guardan como máximo en el registro de una decisión. */
export const MAX_PUNTAJES_EN_EL_REGISTRO = 100;
/** (propuesta) Cuántos intereses puede tener vigentes un miembro a la vez. */
export const MAX_INTERESES_POR_MIEMBRO = 20;
/** (propuesta) Largo máximo del texto de un evento y de un interés (en sus palabras). */
export const MAX_LARGO_DE_EVENTO = 300;
export const MAX_LARGO_DE_INTERES = 300;
/** (propuesta) Un interés propio vence a los 90 días como máximo, aunque el miembro no lo baje. */
export const MAX_VIGENCIA_DE_INTERES_DIAS = 90;
/** (propuesta) Cuántos intereses se le preguntan al clasificador en una sola llamada. */
export const MAX_INTERESES_POR_CLASIFICACION = 50;
/** (propuesta) Cuántos eventos clasifica el router por mundo y por pasada del segundo plano (el resto espera a la próxima). */
export const MAX_EVENTOS_A_CLASIFICAR_POR_PASADA = 100;
/** (propuesta) Cuántas entradas de su bandeja se le cuentan a un miembro en un despertar (el resto espera al próximo). */
export const MAX_ENTRADAS_POR_DESPERTAR_DE_BANDEJA = 10;
/** (propuesta) Cuántos miembros despierta el segundo plano por la bandeja, por mundo y por pasada. */
export const MAX_DESPERTARES_DE_BANDEJA_POR_PASADA = 5;
/** (propuesta) Si un miembro no pudo ser despertado en este lapso (cuota, fallas), lo que le llegó antes se da por perdido: 6 horas. */
export const MAX_ESPERA_DE_DESPERTAR_DE_BANDEJA_MS = 6 * HORA_MS;

/** Contratación (propuesta): avisos abiertos a la vez por empresa y contrataciones por semana. Topes duros del motor, valgan lo que valgan las decisiones de un miembro. */
export const MAX_AVISOS_ABIERTOS_POR_EMPRESA = 3;
export const MAX_CONTRATACIONES_POR_SEMANA = 5;
/**
 * Para contratar, la caja tiene que alcanzar al menos para pagar un mes de todos los sueldos y alquileres, incluido el
 * nuevo. Es un tope duro por ahora: cuando haya banco se levanta (crédito o hablar con alguien del banco). (decidido por Isidoro, 25/12/2026)
 */
export const MESES_DE_GASTO_QUE_DEBE_CUBRIR_LA_CAJA_PARA_CONTRATAR = 1;
export const LARGO_MAXIMO_DE_PUESTO = 40;

/**
 * Postulantes (N2, propuesta). Frenos duros del motor para que la llegada de candidatos no se descontrole, sea lo que sea que decida un miembro:
 * cuántos esperan respuesta a la vez por empresa, cuántos llegan por aviso, cuánto dura un aviso y cuánto espera un candidato antes de irse a otro trabajo.
 */
export const MAX_CANDIDATOS_ESPERANDO_POR_EMPRESA = 3;
export const MAX_CANDIDATOS_POR_AVISO = 3;
export const VENCIMIENTO_DE_AVISO_DIAS = 7;
export const ESPERA_MAXIMA_DEL_CANDIDATO_DIAS = 5;
/** Cotas absurdas del sueldo que pide un candidato (créditos por mes): dentro de ellas el motor no corrige; fuera de ellas se rompen las cuentas. */
export const SUELDO_PEDIDO_MINIMO = 100;
export const SUELDO_PEDIDO_MAXIMO = 500_000;
/** Cuántos mundos como máximo devuelve la consulta de administración. */
export const MAX_MUNDOS_EN_LA_LISTA = 100;

/**
 * Economía cerrada (docs/arquitectura-activos.md, 1.3; decidido por Isidoro el 26/12/2026). Valores de partida: se recalibran
 * jugando con el tablero económico, por eso viven acá y no repartidos por el código.
 */
/** Mensajes de un miembro a un contacto simulado que esperan su respuesta (con tope: no se acumulan sin límite) y cuánto puede medir cada uno. */
export const MAX_MENSAJES_A_CONTACTOS_PENDIENTES = 10;
export const MAX_LARGO_DE_MENSAJE_A_CONTACTO = 600;
/** Un contacto puede cambiar lo que paga un pedido (regateo): dentro de estas cotas el motor no corrige; fuera de ellas se rompen las cuentas. */
export const PAGO_MAXIMO_DE_UN_PEDIDO = 500_000;
export const MAX_CAMBIOS_DE_PAGO_POR_PEDIDO = 5;
/** Iniciativa de los contactos (decidido por Isidoro el 27/12/2026): cada contacto se despierta solo y decide cuándo volver; estas cotas solo cuidan el costo de IA, no su conducta. */
export const MIN_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS = 6 * 3_600_000;
export const MAX_INTERVALO_DE_INICIATIVA_DE_CONTACTO_MS = 30 * 86_400_000;
/** Cuánto espera un contacto, como mucho, hasta su primer despertar propio (se sortea entre 1 día y esto). */
export const PRIMERA_INICIATIVA_DE_CONTACTO_MAX_MS = 4 * 86_400_000;
export const MAX_NOTAS_DE_CONTACTO = 3;
/** Impuesto sobre toda operación comercial, en la política del gobierno al crear el mundo (después es un dato del gobierno). */
export const TASA_DE_IMPUESTO_INICIAL = 0.1;
/** Préstamo del banco con el que arranca cada empresa del jugador (créditos) y su interés mensual fijo. */
export const PRESTAMO_INICIAL = 700_000;
export const TASA_MENSUAL_DEL_PRESTAMO_INICIAL = 0.005;
/** Techo duro de un crédito del banco: meses del gasto mensual de la empresa. */
export const MESES_DE_GASTO_QUE_TOPEA_UN_CREDITO = 6;
/** Total de créditos que existen en un mundo: se crea una sola vez, al generarlo, y desde ahí solo se mueve. */
export const TOTAL_DE_CREDITOS_DEL_MUNDO = 20_000_000;
/** Cuántas transferencias pueden esperar en el mundo a que la capa de entrada las lleve al proveedor (lo más viejo se descarta). */
export const MAX_TRANSFERENCIAS_PENDIENTES = 200;
/** Cuántos ids de movimientos recientes recuerda cada cuenta para no aplicar dos veces lo mismo (el resto se poda). */
export const MAX_MOVIMIENTOS_POR_CUENTA = 400;
/** Cuántos eventos del historial recuerda cada unidad de activo (los más viejos se descartan). */
export const MAX_HISTORIAL_POR_UNIDAD = 50;
/** Cláusulas de un acuerdo: cuántas y cuánto puede medir cada una (lo escriben los miembros). */
export const MAX_CLAUSULAS_POR_ACUERDO = 8;
export const MAX_LARGO_DE_CLAUSULA = 300;
/** Cuántas ofertas de naves se le muestran a los miembros. */
export const MAX_OFERTAS_DE_NAVES = 8;
/** Alquiler mensual de una nave, como fracción de su valor (1/25: lo que pagaba la nave inicial de 500.000 con 20.000). */
export const TASA_MENSUAL_DE_ALQUILER = 0.04;
/** Cuántas operaciones de activos (quemados y cargas de combustible) pueden esperar en el mundo a que la capa de entrada las lleve. */
export const MAX_OPERACIONES_DE_ACTIVOS_PENDIENTES = 100;

/** Banco: toda la deuda junta de una empresa no pasa de este monto, en créditos. Techo duro (Isidoro, 27/12/2026: 1 millón; antes eran 6 meses de gasto). */
export const MAX_DEUDA_TOTAL_CON_EL_BANCO = 1_000_000;
/** La tasa mensual más alta que el banco puede acordar. */
export const MAX_TASA_MENSUAL_DE_PRESTAMO = 0.03;
/** Cada cuánto el banco cobra el interés. */
export const MS_POR_PERIODO_DE_PRESTAMO = 30 * 86_400_000;
/** Cuántos pagos recientes recuerda un acuerdo para no aplicar dos veces el mismo. */
export const MAX_PAGOS_RECORDADOS_POR_ACUERDO = 20;
/** Reanudar la plataforma: intentos fallidos con la clave por hora antes de bloquear los intentos. */
export const MAX_FALLIDOS_POR_HORA = 3;
