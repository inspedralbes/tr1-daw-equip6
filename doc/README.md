# Pixel Plaza G6

**Integrantes**  
Ramses, Pau, Guery y Marc

## 1. Visión del proyecto

Pixel Plaza es una aplicación web multijugador en tiempo real que permite a los usuarios compartir un espacio virtual en 2D.

Cada usuario podrá identificarse, elegir un avatar y moverse por un mapa virtual, donde podrá ver e interactuar con otros jugadores en tiempo real.

Cuando dos o más usuarios se encuentren o se acerquen dentro del espacio virtual, podrán comunicarse mediante videollamadas, audio o chat.

El objetivo es crear un espacio virtual interactivo que permita a las personas reunirse y comunicarse de una forma dinámica.

**Público objetivo**  
Pixel Plaza está dirigido a jóvenes que quieren socializar mientras juegan juntos en un espacio virtual.

### MVP por sprint

| Sprint | Qué debe funcionar al finalizar |
| --- | --- |
| 1 — Mapa e identificación | Cada usuario puede identificarse y mover su avatar por un mapa 2D funcional. |
| 2 — Multijugador | Varios usuarios pueden entrar en el mismo mapa a la vez y ver en tiempo real cómo se mueven los avatares de los demás. |
| 3 — Despliegue y acabado | La aplicación queda desplegada y se puede abrir desde una URL. Se mejora el aspecto visual y se corrigen los fallos detectados al probar las funcionalidades de los sprints anteriores. |

### Stretch goal

Si queda tiempo tras completar el MVP del tercer sprint, se añadirán dos juegos más a Pixel Plaza.

## 2. Diseño UX/UI
### Flujo de usuario

```mermaid
flowchart TD
    A["Página de inicio de sesión"] --> B["Introducir el nombre y elegir el color del avatar"]
    B --> C["Lobby · Movimiento libre por el pasillo y las dos salas"]

    C --> D["Sala 1"]
    D --> E["Hacer una videollamada"]
    D --> F["Consultar la clasificación"]
    E --> C
    F --> C

    C --> G["Sala 2 · Juegos disponibles"]
    G -->|Elegir un juego| H["Pantalla del juego · Se abre el panel de instrucciones"]
    G -->|Seguir explorando| C
    H -->|Cerrar las instrucciones| I["Jugar la partida"]
    I -->|Terminar la partida| J["Resultados · Puntuación y posición en el ranking<br/>Tabla de clasificación a la derecha"]
    J -->|Volver a jugar| I
    J -->|Volver al lobby| C

    C -->|Pulsar Salir| K["Salir de Pixel Plaza"]
```

### Bocetos de las pantallas

#### 1. Inicio de sesión

La pantalla tiene un campo para introducir el nombre de usuario y un selector que permite elegir libremente el color del avatar. Al pulsar **Confirmar**, el usuario entra en el lobby.

![Boceto de la pantalla de inicio de sesión](doc/imagenes/Pantalla1.png)

#### 2. Lobby

El lobby es un mapa con dos salas conectadas por un pasillo. El usuario puede mover su avatar libremente por todo el espacio.

- **Sala superior.** Tiene dos zonas marcadas en el suelo. Al situar el avatar sobre la zona de clasificación, se abre un panel desplegable a la derecha con la tabla de clasificación. En el sprint 2, la zona de contacto abrirá un panel desplegable para hacer videollamadas.
- **Sala inferior.** Cada recuadro representa un juego. Al acercar el avatar a uno de ellos, se abre la pantalla del juego correspondiente.
- **Chat del lobby.** Permanece abierto en la esquina inferior derecha para que los usuarios puedan leer y enviar mensajes mientras se mueven por el mapa.
- **Botón Salir.** Permite salir de Pixel Plaza desde el lobby.

![Boceto del mapa del lobby](doc/imagenes/Pantalla2.png)

#### 3. Pantalla de juego

Al entrar en un juego, se abre un panel con las instrucciones. La partida empieza al cerrarlo. Cada juego tiene sus propias mecánicas, pero todos comparten una estructura similar, con un contador de tiempo o puntuación en la parte superior y un botón para salir del juego.

En **Survivor**, el juego principal del proyecto, los obstáculos se acercan por seis carriles. El jugador solo puede desplazarse horizontalmente, saltando de un carril a otro para esquivarlos. El contador de tiempo se muestra en el centro de la parte superior de la pantalla.

Al terminar la partida, se abre la pantalla de resultados.

![Boceto de la pantalla de juego de Survivor](doc/imagenes/Pantalla3.png)

#### 4. Pantalla de resultados

En el lado izquierdo se muestra el resultado de la partida, en puntos o en tiempo según el juego, junto con la posición del usuario en la clasificación general. Debajo aparecen los botones **Volver a jugar**, para iniciar otra partida del mismo juego, y **Salir al lobby**, para regresar al mapa.

En el lado derecho se muestra la tabla de clasificación con las puntuaciones del resto de jugadores.

![Boceto de la pantalla de resultados](doc/imagenes/Pantalla4.png)

### Boceto del mapa de Phaser

[Insertad el boceto del mapa y explicad qué puede hacer el usuario en cada zona.]

## 3. Arquitectura

### Tecnologías

| Tecnología | Función |
| --- | --- |
| Vue.js 3 | Interfaz de usuario |
| Pinia | Gestión del estado global |
| Phaser 3 | Mapa y movimiento de los avatares |
| Node.js | Servidor backend |
| Socket.IO | Comunicación en tiempo real |
| WebRTC | Videollamadas y comunicación de audio |
| Docker y Docker Compose | Despliegue de la aplicación |

### Diagrama de despliegue

[Insertad el diagrama con el frontend y el backend, cómo se organizan con Docker Compose y cómo se comunican. Incluid el servidor TURN si lo necesitáis.]

### Protocolo de comunicación

[Incluid los eventos de Socket.IO desde el lobby hasta la llamada, con una fila por evento. Añadid también la oferta, la respuesta y los candidatos ICE de la señalización WebRTC.]

| Evento | Emisor → receptor | Cuándo se envía | Datos que contiene |
| --- | --- | --- | --- |
| [Nombre del evento] | [Origen → destino] | [Acción que lo activa] | [Campos del mensaje] |

### Integración entre Vue y Phaser

[Explicad qué mecanismo usaréis para comunicar Vue y Phaser, qué datos pasarán en cada dirección y qué parte gestionará Pinia.]

## 4. Product Backlog

| Prioridad | Sprint | Historia de usuario |
| --- | --- | --- |
| 1 | [Sprint] | Como [rol], quiero [acción] para [objetivo]. |
| 2 | [Sprint] | Como [rol], quiero [acción] para [objetivo]. |

[Taiga – Pixel Plaza G6](https://tree.taiga.io/project/a25guerodmar-pixel-plaza-g6/admin/project-profile/details)

## Estado del proyecto

Proyecto en fase de desarrollo. Se está trabajando en la estructura inicial de la aplicación y en la integración de las tecnologías necesarias para conseguir el funcionamiento multijugador en tiempo real.

**URL de producción**  
Pendiente de despliegue.
