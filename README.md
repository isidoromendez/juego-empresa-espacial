# Light Delay

**¿Pueden los agentes gestionar tu empresa?** Light Delay es un experimento para averiguarlo: una pequeña empresa de logística espacial que se maneja **solo conversando**. Los miembros del equipo son **agentes de IA**, el dueño es **el único humano** y la empresa la opera su gente.

| | |
|---|---|
| **Probalo** | [light-delay.web.app/instalar](https://light-delay.web.app/instalar/): la página para conocer el juego e instalarlo |
| **La app** | [light-delay.web.app](https://light-delay.web.app/): PWA para el celular (también anda en la computadora) |

## La idea central

Vos no tocás menús ni planillas: le escribís a tu equipo. Cada miembro **decide como una persona**, según su puesto, su personalidad y lo que sabe de vos: resuelve solo, te consulta, deduce lo que querés o se lo delega a otro. No hay reglas fijas de cómo se maneja una empresa; el juego modela cómo se comportan las personas y cada dueño la maneja distinto.

El mundo es igual: los bancos, astilleros, proveedores de combustible y clientes también son organizaciones simuladas con miembros que conversan, regatean y tienen intereses propios. Un asistente te dice "le pedí cotización a Orbital Sur, cerré dos viajes con descuento, ¿lo aprobás?" y entre tanto habló con otros agentes sin vos.

## Cómo es el mundo

- **Tiempo real.** El mundo sigue andando aunque cierres la app. Un viaje a la Luna dura días.
- **Ciencia dura.** Sistema solar realista (arranca en 2070 y avanza con el reloj real), una sola física para todos, sin viajes más rápidos que la luz. La señal tarda según la distancia, pero es un detalle: lo importante es conversar.
- **Todo se conserva.** La plata y el combustible no aparecen de la nada; los precios salen de costos reales.
- **Sandbox sin final.** No hay que ganar: la presión viene de la deuda, los costos y el mercado.
- **Cada jugador trae su IA.** Cargás tu propia API key (Google, Anthropic, OpenAI o compatible) y tu equipo piensa con ella.

> **Alcance de esta presentación:** la pantalla de crear empresa ofrece solo **logística espacial**. El diseño sigue pensado para rubro libre (decisión del 29/12/2026, ver [docs/decisiones.md](docs/decisiones.md)).

## Arquitectura general

El mundo vive en el servidor (Cloud Functions y Firestore). Los proveedores crean y poseen lo suyo; los miembros viven dentro del mundo, en la empresa del dueño y en las organizaciones simuladas; y el humano participa por la charla.

```mermaid
flowchart TB
  humano(["Dueño: el único humano"])
  ia["IA del dueño<br/>su propia API key"]

  subgraph celular["PWA en el celular"]
    charla["Charla, canales y tablero"]
  end

  subgraph mundo["El mundo: uno por jugador, en Cloud Functions y Firestore"]
    motor["Motor<br/>reloj real, física, plata y combustible"]

    subgraph proveedores["Proveedores: cada uno posee y calcula lo suyo"]
      pp["Personas<br/>de ahí nacen los miembros"]
      po["Organizaciones<br/>banco, astilleros, combustible, clientes"]
      pa["Activos<br/>naves, estaciones, series"]
    end

    subgraph empresa["Tu empresa, operada por agentes"]
      direction LR
      m1["Asistente"]
      m2["Gerente"]
      m3["Piloto"]
      m4["RR. HH."]
    end

    subgraph otras["Organizaciones simuladas"]
      o1["Miembros del banco,<br/>astilleros, proveedores y clientes"]
    end
  end

  humano <-->|"escribe, decide y aprueba"| charla
  charla <-->|"mensajes y consultas"| empresa
  empresa <-->|"conversan y regatean"| otras
  empresa <-->|"piden hechos y ejecutan"| motor
  pp -->|"crea"| empresa
  po -->|"crea"| otras
  pa -->|"naves y estaciones"| motor
  empresa -.->|"piensan con"| ia
  otras -.->|"piensan con"| ia
```

Cómo leerlo:

- **El humano** participa solo por la charla: pide, pregunta, aprueba y decide lo que importa. No opera nada a mano.
- **El motor** es puro y determinístico: calcula el tiempo, la física y las transferencias, y cumple lo físicamente posible. La IA propone, el motor dispone.
- **Los proveedores** son dueños de sus datos: las personas, las organizaciones y los activos tienen cada uno su paquete y su colección. Solo la capa de entrada los conecta.
- **Los miembros** duermen hasta que los necesitan; la IA solo se usa cuando hay una conversación real.

Los diagramas detallados están en [docs/arquitectura.md](docs/arquitectura.md) y [docs/c4.md](docs/c4.md).

## El código

Monorepo con npm workspaces (Node 22, TypeScript estricto):

| Carpeta | Qué tiene |
|---|---|
| `packages/motor` | Motor puro y determinístico (usa `astronomy-engine` para las efemérides) |
| `packages/modelo` | Contrato entre la app y las funciones |
| `packages/personas`, `organizaciones`, `activos` | Los proveedores |
| `packages/comun`, `packages/contrato` | Azar compartido y topes de seguridad |
| `functions` | Cloud Functions (comandos, despertares, IA por jugador) |
| `apps/pwa` | La app (React + Vite) y la página de instalación (`public/instalar`) |

```bash
npm install            # instala todo
npm test               # tests y chequeo de arquitectura
npm run lint
npm run build
npm run dev -w @light-delay/pwa   # la app en desarrollo
```

Cada pull request publica un preview; cada merge a `main` corre las pruebas y despliega. Los detalles de despliegue y de trabajo están en [CLAUDE.md](CLAUDE.md).

## Documentos

**Para entender el juego:** [visión](docs/vision.md) · [agentes](docs/agentes.md) · [mundo](docs/mundo.md) · [jugabilidad](docs/jugabilidad.md) · [interfaz](docs/ui.md)

**Para entender cómo está hecho:** [arquitectura](docs/arquitectura.md) · [backend](docs/arquitectura-backend.md) · [activos, organizaciones y economía](docs/arquitectura-activos.md) · [miembros y modelos](docs/arquitectura-miembros-y-modelos.md) · [C4](docs/c4.md)

**Decisiones y lo que falta:** [decisiones](docs/decisiones.md) · [preguntas abiertas](docs/preguntas-abiertas.md) · [ideas](docs/ideas.md)

<details>
<summary>Todos los documentos</summary>

| Documento | Qué tiene |
|---|---|
| [docs/decisiones.md](docs/decisiones.md) | Registro de lo decidido, por fecha |
| [docs/vision.md](docs/vision.md) | Qué es el juego, qué tiene que sentir el jugador, qué no es |
| [docs/mundo.md](docs/mundo.md) | El sistema solar de 2070: lugares, recursos, distancias, riesgos |
| [docs/jugabilidad.md](docs/jugabilidad.md) | Cómo arranca la partida, contratación, pedidos |
| [docs/agentes.md](docs/agentes.md) | Cómo son los agentes, memoria, relaciones, demora de señal |
| [docs/ui.md](docs/ui.md) | Experiencia en el celular y temas |
| [docs/rubros.md](docs/rubros.md) · [docs/modulos.md](docs/modulos.md) · [docs/verticales.md](docs/verticales.md) | Rubros, módulos comunes y otros mundos posibles |
| [docs/arquitectura.md](docs/arquitectura.md) · [docs/arquitectura-backend.md](docs/arquitectura-backend.md) · [docs/c4.md](docs/c4.md) | Arquitectura técnica |
| [docs/arquitectura-activos.md](docs/arquitectura-activos.md) | Diseño integral de activos, organizaciones y economía, con los principios de diseño |
| [docs/arquitectura-miembros-y-modelos.md](docs/arquitectura-miembros-y-modelos.md) | Servicio de miembros y modelos |
| [docs/diseno-bono-y-crecimiento.md](docs/diseno-bono-y-crecimiento.md) | Bono por rendimiento e interés de crecer (en papel) |
| [docs/mvp-y-tecnica.md](docs/mvp-y-tecnica.md) · [docs/plan-de-implementacion.md](docs/plan-de-implementacion.md) · [docs/releases.md](docs/releases.md) | MVP, plan por etapas y releases |
| [docs/competencia.md](docs/competencia.md) | Juegos parecidos y nuestro diferencial |
| [docs/preguntas-abiertas.md](docs/preguntas-abiertas.md) · [docs/ideas.md](docs/ideas.md) | Lo que falta decidir y las ideas para más adelante |

</details>

## Quién decidió qué

Las ideas centrales son de Isidoro: el dueño humano de una empresa operada por agentes, los miembros que deciden como personas, el mundo espacial creíble, el sandbox sin final y el tiempo real. En los documentos, lo que dijo o aceptó él figura como decidido, y lo que propuso Claude está marcado como **(propuesta)** hasta que lo confirme.
