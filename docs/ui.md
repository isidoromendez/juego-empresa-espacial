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
