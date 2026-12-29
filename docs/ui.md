# Experiencia de usuario (PWA, celular primero)

La sensación buscada: **una app de mensajería de trabajo**, como WhatsApp mezclado con Slack, pero de tu empresa en el espacio.

## Pestañas (propuesta)

1. **Mensajes** (pantalla principal)
   - Bandeja de conversaciones: tu equipo, clientes, proveedores, gente de otras estaciones.
   - Cada contacto muestra **dónde está** y **cuánto tarda la señal**, con un relojito si está lejos.
   - Conversaciones entre agentes (por ejemplo, entrevistas de RRHH) para leer o resumir.

2. **Tablero** (cambia según el rubro)
   - Logística: **mapa simple del sistema solar** con tus naves, sus rutas y en qué va cada una.
   - Taller de reparación: **hangares**, qué nave está en cada uno, qué falla tiene y para cuándo está.
   - Repuestos: depósitos, stock y pedidos.
   - Para todos: la plata y los pedidos abiertos.

3. **Equipo**
   - Fichas de cada empleado con hechos: perfil, puesto, antigüedad, sueldo, ubicación, último contacto y **notas del dueño**. **Sin indicadores de humor ni de relación** (decidido 03/12): eso se percibe en cómo te tratan (ver [decisiones.md](decisiones.md)).
   - Puestos abiertos, avisos publicados y candidatos.

## Notificaciones

Las notificaciones del celular traen los mensajes urgentes, para que sientas que la empresa te reclama, como si fuera tu WhatsApp de trabajo.

## Principios

- **Mobile-first:** se juega de a ratos, en el celular.
- **Liviano:** nada de gráficos pesados. El mapa es esquemático.
- **La mensajería y el equipo son iguales para todos los rubros**; lo que cambia es la vista principal del tablero.

## Propuesta de interfaz del 03/12 (propuesta)

- **La app es tu teléfono de trabajo de 2070** (interfaz diegética, como *Lifeline*, *Replica* u *Orwell*).
- **Cuatro pestañas**, todo a una mano:
  1. **Hoy:** el parte de tu mano derecha y de 1 a 3 decisiones pendientes como tarjetas (quién te necesita, qué pasa, cuánto tiempo tenés).
  2. **Mensajes:** tipo WhatsApp. La señal se ve viajar ("llega en 14 min") y las decisiones aparecen como respuestas con el costo a la vista, con texto libre siempre disponible.
  3. **Operaciones:** mapa esquemático Tierra–Luna con naves y rutas; plata, pedidos abiertos y meta actual.
  4. **Equipo:** fichas con hechos y notas del dueño; avisos y candidatos.
- **Estilo:** fondo oscuro sobrio; color cálido para lo humano (mensajes, gente) y frío para los datos (mapa, números).
- **Buenas prácticas:** nada de muros de texto (la IA resume); mostrar la consecuencia antes de decidir; pocas notificaciones que valgan la pena; legibilidad antes que estética.

## Dirección visual e interfaz (decidido el 03/12, maquetas V4)

Maquetas: lienzo "Light Delay — maquetas" (páginas V1 a V4 y "Rubro · Astillero y taller").

- **Estilo "consola de misión":** fondo negro, texto blanco y grises, un solo acento ámbar para lo que necesita atención; títulos en letra condensada en mayúsculas, números en monoespaciada; líneas finas, esquinas rectas, sin tarjetas redondeadas ni sombras.
- **Pestañas:** Hoy · Canales · Operaciones · Equipo.
- **Hoy:** el parte de la mano derecha y las decisiones por urgencia; todo tocable y lleva al canal. Cuenta regresiva en vivo (T−MM:SS) que ya descuenta Δt; al tocarla, explica. La hora alterna entre "TIERRA UTC−3" y "OPERACIÓN DÍA 094".
- **Canales** (no "chat"): lista con lo urgente arriba. Cada nave tiene canales PUENTE, TELEMETRÍA y ALERTAS; personas y clientes tienen el suyo. En el resto de la app los vínculos usan la sigla **CH**.
- **Mensajes en un canal:** sin globitos ni etiqueta "vos"; estados **TX / RX / ACK** con hora (el ACK se conoce un Δt después); hora de llegada en hora Tierra; "RESP. MÍN." = ida y vuelta; tras enviar, "ESPERANDO" en vivo.
- **Operaciones:** vista general (mapa, operaciones por urgencia, empresa: caja, gasto, metas) y detalle de cada operación (módulo del rubro arriba, datos genéricos abajo: cliente, carga, entrega, cobro, costo, margen).
- **Trayectorias con física real:** elipse translunar con la Tierra en un foco, TLI tangente a LEO, LOI a órbita lunar baja, la Luna apuntada donde estará al llegar.
- **Nave:** matrícula como identificación principal (explicación al tocarla), modelo, telemetría en vivo (Δt −1,0 s), estados de sistemas (propulsión "en reposo"), carga en t, tripulación, mantenimiento con dónde y cuándo, contrato (alquiler o financiación).
- **Matrículas:** formato fijo registro–tipo–número (ej. LN-CG-0204), asignado por el motor con un contador único por mundo; nunca por la IA.
- **Equipo** es la lista; el **Legajo** es la ficha de cada persona, con bitácora de notas fechadas.
- **Punto de entrega** (órbita o superficie) se negocia con el cliente y cambia el precio.

## Temas (18/12/2026)

Isidoro pidió que el jugador pueda elegir el tema de la interfaz, siempre minimalista (fondo, texto, un gris, una línea fina y **un solo acento**), moderno y simple, con alternativas **oscuras y claras**, y sin perder ningún elemento. Boceto en el lienzo "Light Delay — bocetos de temas".

- **Siete temas:** oscuros Plano azul (azul de plano técnico con cuadrícula y naranja; el inicial desde el 29/12/2026), Consola ámbar (el de antes), Grafito hielo y Medianoche menta; claros Papel ámbar, Nieve azul y Blanco verde azulado.
- **Solo cambian los colores.** Las pestañas, los elementos, las tipografías, las esquinas rectas y la estructura son los mismos en todos.
- **Dónde se elige:** Hoy › Tema. Se recuerda en este dispositivo (no en el mundo) y se aplica antes del primer dibujo para que no parpadee; también tiñe la barra del navegador.
- **Cómo está hecho:** cada tema es un juego de variables CSS (`[data-tema]` en `estilos.css`); la lista y los nombres están en `apps/pwa/src/temas.ts`. Un tema nuevo es un bloque de variables más una entrada en la lista.
- **Contraste:** los colores de texto y acento pasan 4,5:1 sobre el fondo en los siete.
- **Fuera de este corte:** seguir el modo claro/oscuro del dispositivo ("automático") y elegir el tema antes de ingresar.

## Cabecera (18/12/2026)

Arriba a la izquierda va **el nombre de la empresa del jugador** (Isidoro, 18/12: lo importante para el jugador es su empresa, no el producto) y, debajo, más chico y en gris, **Light Delay**. Un nombre largo se corta con "…" para no empujar la hora ni "Salir". Mientras no hay empresa (ingreso y empresa nueva) la cabecera dice "Light Delay" como título, sin segunda línea. El nombre se lee en vivo de la empresa, así que aparece apenas se crea la partida.

## Ajustes (18/12/2026)

Decidido por Isidoro: una sección de Ajustes, con los temas bajo "ajustes de Light Delay" y las cosas de la empresa bajo "ajustes de [nombre de la empresa]". El resto del diseño lo aprobó viendo los bocetos.

- **Entrada:** engranaje arriba a la derecha de la cabecera (reemplaza a "Salir"). Abre el índice; tocarlo de nuevo vuelve a las pestañas.
- **Ajustes de Light Delay:** Tema, Avisos, Costo de IA y diagnóstico, y Cuenta (Salir). Antes estaban al pie de Hoy.
- **Ajustes de [empresa]:** Sueldos (solo informativo; cambiar el día de pago queda para la próxima versión, idea 11 de `docs/ideas.md`) y Lineamientos (aviso de "más adelante" hasta implementarlo).
- **Hoy:** mientras los avisos se puedan activar y no lo estén, muestra un recordatorio con un botón a Ajustes.
- `#diagnostico` en la dirección sigue abriendo el diagnóstico.
- Sin aviso de privacidad en el MVP (decidido el 18/12/2026; se revisa al salir del MVP).
- (propuesta, sin hacer) Tema "automático" según el sistema y elegir tema antes de ingresar.

### Lineamientos (propuesta del 18/12/2026, sin implementar)

Ajustes de la empresa › Lineamientos. Boceto en el lienzo "Light Delay — bocetos de ajustes". El modelo está en la idea 7 de `docs/ideas.md`.

- **Documento vigente:** líneas numeradas, con la versión, la fecha y el contador de líneas (N de 20), y el botón Editar.
- **Editar:** un campo por línea con contador de caracteres (hasta 200) y botón para quitarla, más agregar línea.
- **Revisar y publicar:** qué cambió respecto de la versión anterior (agregada, cambiada o quitada), una nota opcional y el interruptor "Avisar al equipo", con el texto exacto del mensaje.
- Sin historial de versiones y sin mostrar quién leyó el documento.

