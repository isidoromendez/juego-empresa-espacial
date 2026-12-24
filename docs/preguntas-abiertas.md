# Preguntas abiertas

Cerradas el 29 y 30/11/2026 (ver [decisiones.md](decisiones.md)): nombre (**Light Delay**), fecha del mundo, economía, ritmo, ausencia del jugador, motor vs. IA, multijugador, monetización, plantillas de rubro y alcance del MVP.

Lo que queda abierto:

- **Estudio de la economía:** validar con simulación y playtests los números del 03/12 (ver [decisiones.md](decisiones.md)).
- **Límites del plan gratis y precio de la suscripción.**
- **Detalle del motor vs. IA:** ajustar el reparto cuando se mida el costo real en el MVP.
- **Chequeo formal del nombre** (marcas, dominios, tiendas) antes de publicar.
- **Interfaz gráfica** (próximo tema).
- **Arquitectura técnica:** aprobar [arquitectura.md](arquitectura.md) (decisiones en la sección 13) y [arquitectura-backend.md](arquitectura-backend.md) (sección 16).
- **Jugadores políticos** (idea a futuro): roles que no manejan una empresa sino el Estado o la regulación.
- **Versión para la tele (Android TV)** (idea a futuro, no para el MVP): ahora vive en [ideas.md](ideas.md).
- **Ideas de otras verticales** (ver [verticales.md](verticales.md)).
- **Multijugador y hibernación** (planteado por Isidoro el 12/12/2026): en un mundo compartido el reloj es del mundo y no de cada jugador, así que no debería hibernar mientras haya miembros activos, porque las interacciones entre jugadores no pueden quedar dormidas ni desincronizarse al volver uno. Falta decidir qué pasa si todos los miembros se van (¿hiberna igual?, ¿cuándo?) y cómo se reparte el costo de mantener vivos los mundos compartidos. Hoy es un mundo por jugador y la hibernación es a los 3 días.

- **Cómo decide un miembro (eje del juego, 16/12/2026):** qué decide el motor con perfiles y qué decide la IA cuando el gerente de operaciones evalúa pedidos y manda las naves; cómo aprende lo que el dueño prefiere (lo que dijo, lo que corrigió) para saber cuándo consultar; cómo se ve eso en la app (¿canal con el gerente, propuestas en Hoy?); y qué hacen las naves mientras tanto. Hoy hay un regreso vacío fijo a las 84 horas, provisorio.

- **Hallazgos de la simulación de 75 días (18/12/2026, a revisar con Isidoro; todo esto es propuesta de revisión, nada está decidido):** se simuló un dueño ausente durante 75 días con el segundo plano real (`functions/src/juego/aplicacion/mes.test.ts`). Anda sin fallos, la agenda y las posturas quedan acotadas, el mundo hiberna y al volver se pone al día en milisegundos. Pero:
  - **Economía (Isidoro, 18/12/2026: por ahora queda así, desbalanceada a propósito; falta crear otros elementos del juego antes de balancearla):** con una sola nave y el dueño sin hacer nada, la caja sube de 150.000 a ~880.000 cr en 75 días (≈ +10.000 por día). Hoy el juego se gana solo: falta fricción o costos (mantenimiento de naves, combustible, imprevistos, un costo por tener un gerente que decide solo).
  - **Los pedidos vencidos le restaban al gerente (corregido el 18/12/2026, confirmado por Isidoro):** cada hecho se anota a quien decidió, sin mirar el puesto. Un pedido que vence porque el gerente consultó al dueño y no hubo respuesta es un `dudoso` suyo; uno que vence sin que nadie decida nada (sin nave libre) no es un hecho de nadie. En la simulación de 75 días pasó de 84 dudosos contra 22 aciertos a 1 contra 22.
  - **Crecimiento del documento del mundo (poda de pedidos hecha el 18/12/2026, a confirmar los números):** se podan los pedidos vencidos o entregados hace más de 30 días (propuesta); los abiertos y en curso no se podan nunca. En la simulación de 75 días los pedidos guardados se estabilizan en ~45 (antes crecían hasta 109) y el mundo pasó de 44 KB a 30 KB. Lo mismo se hizo con las `decisiones` resueltas (30 días desde su plazo, propuesta): se estabilizan en ~7 y el mundo queda plano en ~26 KB desde el día 45. Los avisos y anexos (documentos aparte) se limpian una vez por día (30 y 90 días, confirmado). Los `comandos` de idempotencia también se limpian (30 días, confirmado). Falta decidir qué hacer con `activos` si algún día una nave puede perderse o venderse.
  - **Consultas casi inexistentes:** con el dueño ausente y sin criterios, el gerente consultó 1 vez en 75 días (el resto lo resolvió o lo dejó vencer). Revisar si eso es lo que se quiere: ¿debería consultar más cuando el dueño no dijo nada?
  - **Ausencias largas resumidas:** al volver tras 75 días el mundo se pone al día (1.118 eventos en ~30 ms), pero se pierden los partes y avisos de ese período (ya estaba anotado: no se guardan partes de ausencias resumidas de más de 7 días).
- **Errores claros y economía (18/12/2026):** el mecanismo de errores claros está listo pero ningún evento lo dispara. Qué tiene que traer la economía para que haya consecuencias (costos, penalidades, aviso previo de caja baja) está en la idea 13 de `docs/ideas.md`. Hay que retomarlo cuando Isidoro vuelva a la economía.
- **Capacidades de los miembros (18/12/2026):** ya está decidido que los miembros actúan sobre la empresa con capacidades que trae el puesto y que el dueño puede dar hablando, y que lo que nadie puede hacer llega al dueño como decisión (ver `docs/decisiones.md`). Falta confirmar el orden de trabajo propuesto, y definir: si el dueño puede quitar una capacidad, qué pasa con una capacidad cuando el miembro se va, y si Marina (o quien tenga la capacidad) contrata sola o te consulta (depende de cada miembro).
