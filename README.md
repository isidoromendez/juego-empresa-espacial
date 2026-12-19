# Light Delay

Un juego conversacional para el celular donde sos el **dueño de una empresa en el espacio**. Vos estás en la Tierra, tu empresa trabaja en el sistema solar, y la manejás como un dueño de verdad: contratando gente, delegando, atendiendo mensajes de tu equipo y de tus clientes, y construyendo relaciones con ellos.

Todas las personas del juego (empleados, candidatos, clientes, proveedores) son **agentes de IA** con perfil, personalidad y memoria propia.

> Estado: **idea en desarrollo**. Todavía no hay código. Este repo junta lo que se definió en las charlas del 28, 29 y 30/11/2026. Las decisiones están en [docs/decisiones.md](docs/decisiones.md).

## La idea en una página

- **Sandbox persistente, sin final.** No hay que ganar: la gracia es vivir el rol de dueño. La partida empieza creando la empresa y sigue para siempre.
- **Tiempo real.** El mundo sigue andando aunque cierres la app. Un viaje a la Luna dura días; uno a Marte, meses.
- **Rubro libre.** Cada jugador imagina su propia empresa dentro del mundo espacial: logística, minería, reparación de naves, repuestos, escuela de pilotos, fabricación de materiales, lo que quiera.
- **Contratar es el corazón.** Podés entrevistar candidatos vos mismo, o contratar a alguien de recursos humanos para que publique avisos y entreviste por vos. El motor del juego genera candidatos que se postulan.
- **Los agentes te buscan a vos.** Un capitán te escribe porque tuvo una avería; un cliente pide hablar con el dueño para negociar algo especial. Cada uno recuerda cómo lo trataste.
- **Ciencia dura.** Sistema solar realista que arranca en 2070 y avanza con el tiempo real (fecha real + 44 años), sin viajes más rápidos que la luz. La señal tarda según la distancia: instantánea en la misma estación, cerca de un segundo con la Luna, minutos con Marte.
- **Plataforma:** PWA (web instalable en el celular), con un modelo de lenguaje de plan gratuito para el MVP.

## Documentos

| Documento | Qué tiene |
|---|---|
| [docs/decisiones.md](docs/decisiones.md) | Registro de lo decidido, por fecha |
| [docs/rubros.md](docs/rubros.md) | Los 6 rubros mínimos del ecosistema del MVP |
| [docs/modulos.md](docs/modulos.md) | Una sola app para todos los rubros: estructura común + módulos |
| [docs/vision.md](docs/vision.md) | Qué es el juego, qué tiene que sentir el jugador, qué no es |
| [docs/mundo.md](docs/mundo.md) | El sistema solar de 2070: lugares, recursos, distancias, riesgos |
| [docs/jugabilidad.md](docs/jugabilidad.md) | Cómo arranca la partida, contratación, pedidos, rubros como plantillas |
| [docs/agentes.md](docs/agentes.md) | Cómo son los agentes, memoria, relaciones, demora de señal |
| [docs/ui.md](docs/ui.md) | Experiencia en el celular: mensajes, tablero según el rubro, equipo |
| [docs/mvp-y-tecnica.md](docs/mvp-y-tecnica.md) | Primer corte del MVP y opciones técnicas |
| [docs/arquitectura.md](docs/arquitectura.md) | Arquitectura técnica (aprobada el 04/12/2026) |
| [docs/arquitectura-backend.md](docs/arquitectura-backend.md) | Backend: módulos, servicios, transacciones, colas e IA (aprobado el 04/12/2026) |
| [docs/arquitectura-miembros-y-modelos.md](docs/arquitectura-miembros-y-modelos.md) | Servicio de miembros y modelos (empresa, activos, mundo): investigación del 18/12/2026, sin decidir ni implementar |
| [docs/c4.md](docs/c4.md) | Diagramas C4: contexto, contenedores, componentes, dinámico y despliegue (aprobados el 04/12/2026) |
| [docs/plan-de-implementacion.md](docs/plan-de-implementacion.md) | Plan por etapas y pull requests para la software factory (propuesta) |
| [docs/competencia.md](docs/competencia.md) | Juegos parecidos y nuestro diferencial |
| [docs/preguntas-abiertas.md](docs/preguntas-abiertas.md) | Lo que falta decidir |
| [docs/ideas.md](docs/ideas.md) | Ideas para próximas versiones (sin decidir) |
| [docs/verticales.md](docs/verticales.md) | Otros mundos posibles con el mismo motor |

## Quién decidió qué

Las ideas centrales (dueño de una empresa, agentes que se entrevistan, RRHH que contrata por vos, rubro libre, mundo espacial creíble, sandbox sin final, tiempo real, el capitán o el cliente que te llaman, PWA) son de Isidoro. El 29 y 30/11 Isidoro cerró ritmo, ausencia, economía, monetización, fecha, motor vs. IA, multijugador, plantillas, ecosistema, MVP y nombre (ver [docs/decisiones.md](docs/decisiones.md)). Lo que sigue marcado como **propuesta** surgió de la charla con Claude y todavía no está decidido.
