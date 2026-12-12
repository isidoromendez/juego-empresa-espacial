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
- **Versión para la tele (Android TV)** (idea a futuro, no para el MVP): un modo "control de misión" para mirar desde el sillón cómo va la empresa (mapa orbital, telemetría en vivo, cuentas regresivas). En la tele se decide con opciones y el control remoto, y se conversa por voz (escribir con el control no funciona). Camino propuesto: primero enviar al televisor con Chromecast una pantalla de solo mirar, con el celular como control remoto; si gusta, recién entonces una app de Android TV. Contras: tele compartida (privacidad), sin notificaciones como en el celular, la PWA no se instala nativa en Android TV, tienda chica. Precaución desde ya: separar motor y datos de la interfaz para que la tele sea solo otra vista.
- **Ideas de otras verticales** (ver [verticales.md](verticales.md)).
- **Multijugador y hibernación** (planteado por Isidoro el 12/12/2026): en un mundo compartido el reloj es del mundo y no de cada jugador, así que no debería hibernar mientras haya miembros activos, porque las interacciones entre jugadores no pueden quedar dormidas ni desincronizarse al volver uno. Falta decidir qué pasa si todos los miembros se van (¿hiberna igual?, ¿cuándo?) y cómo se reparte el costo de mantener vivos los mundos compartidos. Hoy es un mundo por jugador y la hibernación es a los 3 días.
