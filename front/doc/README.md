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

![Boceto de la pantalla de inicio de sesión](imagenes/Pantalla1.png)

#### 2. Lobby

El lobby es un mapa con dos salas conectadas por un pasillo. El usuario puede mover su avatar libremente por todo el espacio.

- **Sala superior.** Tiene dos zonas marcadas en el suelo. Al situar el avatar sobre la zona de clasificación, se abre un panel desplegable a la derecha con la tabla de clasificación. En el sprint 2, la zona de contacto abrirá un panel desplegable para hacer videollamadas.
- **Sala inferior.** Cada recuadro representa un juego. Al acercar el avatar a uno de ellos, se abre la pantalla del juego correspondiente.
- **Chat del lobby.** Permanece abierto en la esquina inferior derecha para que los usuarios puedan leer y enviar mensajes mientras se mueven por el mapa.
- **Botón Salir.** Permite salir de Pixel Plaza desde el lobby.

![Boceto del mapa del lobby](imagenes/Pantalla2.png)

#### 3. Pantalla de juego

Al entrar en un juego, se abre un panel con las instrucciones. La partida empieza al cerrarlo. Cada juego tiene sus propias mecánicas, pero todos comparten una estructura similar, con un contador de tiempo o puntuación en la parte superior y un botón para salir del juego.

En **Survivor**, el juego principal del proyecto, los obstáculos se acercan por seis carriles. El jugador solo puede desplazarse horizontalmente, saltando de un carril a otro para esquivarlos. El contador de tiempo se muestra en el centro de la parte superior de la pantalla.

Al terminar la partida, se abre la pantalla de resultados.

![Boceto de la pantalla de juego de Survivor](imagenes/Pantalla3.png)

#### 4. Pantalla de resultados

En el lado izquierdo se muestra el resultado de la partida, en puntos o en tiempo según el juego, junto con la posición del usuario en la clasificación general. Debajo aparecen los botones **Volver a jugar**, para iniciar otra partida del mismo juego, y **Salir al lobby**, para regresar al mapa.

En el lado derecho se muestra la tabla de clasificación con las puntuaciones del resto de jugadores.

![Boceto de la pantalla de resultados](imagenes/Pantalla4.png)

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

```mermaid
flowchart LR
    playerA["Navegador del jugador A"]
    playerB["Navegador del jugador B"]

    subgraph compose["Servidor de Pixel Plaza · Docker Compose"]
        frontend["Contenedor frontend · Vue 3, Pinia y Phaser 3"]
        backend["Contenedor backend · Node.js y Socket.IO"]
    end

    turn["Servidor TURN opcional"]

    playerA -->|"HTTPS · Carga de la aplicación"| frontend
    playerB -->|"HTTPS · Carga de la aplicación"| frontend

    playerA <-->|"Socket.IO"| backend
    playerB <-->|"Socket.IO"| backend

    playerA <-->|"WebRTC · Audio y vídeo directos"| playerB
    playerA -.->|"Conexión si hace falta retransmitir"| turn
    playerB -.->|"Conexión si hace falta retransmitir"| turn
```

En el sprint 2, la zona de contacto abrirá un panel para iniciar videollamadas. Socket.IO intercambiará los mensajes necesarios para establecer la conexión. Una vez conectados, WebRTC transmitirá en directo el vídeo de la cámara y el audio del micrófono únicamente entre los jugadores que participen en la llamada y mientras esté activa.

WebRTC intenta establecer la conexión de audio y vídeo directamente entre los navegadores. STUN ayuda a descubrir rutas; si la conexión directa no es posible, Coturn puede retransmitir el tráfico como servidor TURN. Para pruebas locales suele bastar STUN. Socket.IO intercambia la señalización por HTTPS y Nginx reenvía `/socket.io/` al backend.

El backend genera credenciales TURN temporales compatibles con la autenticación REST de Coturn. Configura `TURN_URLS`, `TURN_SHARED_SECRET` y `TURN_CREDENTIAL_TTL_SECONDS` en `back/.env`. Copia `back/.env.coturn.example` a `back/.env.coturn` y configura allí el mismo `TURN_SHARED_SECRET` y el `TURN_REALM`; `TURN_EXTERNAL_IP` solo hace falta si Coturn está detrás de NAT o anuncia una IP distinta. No incluyas el secreto en el frontend ni en el repositorio.

El servicio Coturn de Docker se inicia en Linux con `docker compose --profile turn up -d`. Usa la red del host y no está pensado para Docker Desktop en Windows. El firewall debe permitir UDP/TCP 3478 y el rango UDP 49160-49200.

### Protocolo de comunicación

Al entrar en la zona de contacto, se abre un panel con los jugadores conectados al lobby. El usuario elige a un jugador y le envía una invitación. La videollamada empieza cuando el otro jugador acepta.

Cada juego tiene su propia clasificación. A partir del sprint 2, el servidor guardará los resultados de las partidas para que se conserven aunque se reinicie.

| Evento | Emisor → receptor | Cuándo se envía | Datos que contiene |
| --- | --- | --- | --- |
| `lobby:entrar` | Navegador → servidor | El jugador confirma su nombre y el color del avatar. | `nombre`, `color` |
| `lobby:estado` | Servidor → jugador que entra | El servidor incorpora al jugador al lobby y le envía el estado inicial. | `miUsuarioId`, `jugadores` con `usuarioId`, `nombre`, `color`, `x` e `y` |
| `lobby:jugadorEntró` | Servidor → resto del lobby | Entra un jugador nuevo. | `usuarioId`, `nombre`, `color`, `x`, `y` |
| `lobby:mover` | Navegador → servidor | El jugador cambia la posición de su avatar. | `x`, `y` |
| `lobby:jugadorMovido` | Servidor → resto del lobby | El servidor comunica la nueva posición del avatar. | `usuarioId`, `x`, `y` |
| `lobby:salir` | Navegador → servidor | El jugador pulsa **Salir**. | Sin campos. El servidor usa la conexión para identificarlo. |
| `lobby:jugadorSalió` | Servidor → resto del lobby | Un jugador sale o se desconecta. | `usuarioId` |
| `chat:enviar` | Navegador → servidor | Un jugador envía un mensaje en el chat del lobby. | `texto` |
| `chat:mensaje` | Servidor → todos los jugadores del lobby | El servidor distribuye el mensaje. | `usuarioId`, `nombre`, `texto` |
| `clasificacion:consultar` | Navegador → servidor | Se abre el panel de clasificación en el lobby y se solicita la tabla del juego correspondiente. | `juegoId` |
| `partida:resultado` | Navegador → servidor | El jugador acaba una partida y envía su resultado. A partir del sprint 2, el servidor lo guarda antes de devolver la clasificación actualizada. | `juegoId`, `resultado` en puntos o tiempo, según el juego |
| `clasificacion:datos` | Servidor → navegador | El servidor devuelve la clasificación del juego consultado en el lobby o la del juego que se acaba de jugar. | `juegoId`, `posicionPropia`, `entradas` con `nombre`, `resultado` y `posicion` |
| `llamada:solicitar` | Navegador → servidor | Un jugador elige a otro desde el panel de contacto e inicia una invitación. | `destinatarioId` |
| `llamada:estado` | Servidor → navegador que llama | El servidor confirma que la invitación fue enviada. | `llamadaId`, `estado` (`invitando`) |
| `llamada:invitacion` | Servidor → jugador invitado | El servidor entrega la invitación. | `llamadaId`, `remitenteId`, `nombreRemitente` |
| `llamada:responder` | Jugador invitado → servidor → jugador que invitó | El jugador invitado acepta o rechaza la llamada. | `llamadaId`, `aceptada` |
| `webrtc:oferta` | Jugador que inició la llamada → servidor → otro jugador | Tras la aceptación, el navegador que inició la llamada envía la oferta WebRTC. | `llamadaId`, `oferta` con `type` y `sdp` |
| `webrtc:respuesta` | Jugador que recibió la oferta → servidor → otro jugador | El navegador que recibió la oferta genera la respuesta WebRTC. | `llamadaId`, `respuesta` con `type` y `sdp` |
| `webrtc:ice` | Cualquiera de los navegadores → servidor → otro navegador | Un navegador descubre un candidato ICE que puede utilizarse para establecer la conexión. | `llamadaId`, `candidato` con `candidate`, `sdpMid` y `sdpMLineIndex` |
| `llamada:finalizar` | Navegador → servidor → otro jugador | Uno de los jugadores cuelga, la invitación caduca o se desconecta un participante. | `llamadaId`; el servidor añade `motivo` |
| `llamada:error` | Servidor → navegador | Una solicitud o señalización no es válida, el destinatario no está disponible o un jugador está ocupado. | `code`, `message` |

Socket.IO transporta la señalización de la llamada. Una vez establecida la conexión, WebRTC transmite el audio y el vídeo en directo únicamente entre los participantes mientras la llamada esté activa.

### Integración entre Vue y Phaser

### Integración entre Vue y Phaser

La integración entre Vue 3 y Phaser 3 se realiza mediante un componente llamado `PhaserCanvas.vue`, que se encarga de crear y gestionar la instancia del juego dentro de la aplicación.

Vue controla la interfaz y los diferentes componentes de la aplicación, mientras que Phaser se encarga de representar el mapa, gestionar los avatares, controlar el movimiento de los jugadores y detectar las zonas del escenario.

**Comunicación de Vue hacia Phaser**

Vue envía información a Phaser mediante `props` del componente `PhaserCanvas.vue`. Actualmente se le pasan los siguientes datos:

- `nom`: nombre del usuario que ha iniciado sesión.
- `color`: color elegido para el avatar.
- `posicionInicial`: posición inicial del jugador, que el componente admite como propiedad opcional.

Estos datos se utilizan al crear la escena `MapScene`, para configurar el avatar del usuario.

**Comunicación de Phaser hacia Vue**

Phaser utiliza eventos personalizados para comunicar a Vue información sobre lo que sucede en el mapa. Estos eventos se reciben en `PhaserCanvas.vue` y se transmiten al componente principal mediante eventos de Vue (`emit`).

Los principales eventos son:

- `mapa-carregat`: informa de que el mapa se ha cargado y envía los elementos detectados. Vue utiliza esta información para guardar las zonas en Pinia.
- `canvi-zona`: informa de que el jugador ha entrado o salido de una zona. Vue actualiza la zona actual del usuario y decide qué panel o funcionalidad debe mostrar.
- `posicio-jugador`: comunica la posición actual del avatar mediante sus coordenadas X e Y.

**Comunicación con Socket.IO**

Además de la comunicación entre Vue y Phaser, la escena `MapScene` utiliza Socket.IO directamente para enviar y recibir información de los jugadores.

De esta manera, cuando un jugador se mueve, Phaser envía sus coordenadas al servidor y recibe las actualizaciones de posición de los demás jugadores para representarlos en el mapa en tiempo real.

**Gestión del estado mediante Pinia**

Pinia se utiliza para almacenar y compartir los datos que necesitan los diferentes componentes de Vue. El proyecto cuenta con tres stores principales:

- `user`: almacena el nombre y el color del usuario conectado.
- `room`: gestiona la lista de jugadores, las zonas del mapa, la zona actual y la ocupación de cada sala.
- `chat`: almacena los mensajes del chat y permite que los componentes compartan su contenido.

En resumen, Vue se encarga de la interfaz y de gestionar los datos de la aplicación, Phaser controla la parte visual e interactiva del mapa y Pinia mantiene el estado compartido entre los componentes. Socket.IO permite sincronizar los movimientos y estados de los jugadores entre los diferentes usuarios conectados.

## 4. Product Backlog

| Prioridad | Sprint | Historia de usuario |
| --- | --- | --- |
| 1 | [Sprint] | Como [rol], quiero [acción] para [objetivo]. |
| 2 | [Sprint] | Como [rol], quiero [acción] para [objetivo]. |

[Taiga – Pixel Plaza G6](https://tree.taiga.io/project/a25guerodmar-pixel-plaza-g6/admin/project-profile/details)

## Estado del proyecto

Proyecto en fase de desarrollo. Se está trabajando en la estructura inicial de la aplicación y en la integración de las tecnologías necesarias para conseguir el funcionamiento multijugador en tiempo real.

**URL de producción**  

https://spacebar.daw.inspedralbes.cat/

