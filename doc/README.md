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

El mapa tiene dos habitaciones y un pasillo. El pasillo, aparte de ser una zona de paso hacia las habitaciones, también contiene el spawn.

La habitación de abajo es la zona de juegos. Entrando en cualquiera de los cuadrados se accede al juego correspondiente.

En la habitación de arriba tenemos la sala de reuniones, donde se pueden realizar videollamadas, y el apartado de clasificaciones, donde se pueden consultar las puntuaciones de los usuarios en los diferentes juegos.

<img width="567" height="395" alt="image" src="https://github.com/user-attachments/assets/bcf92756-5c17-4684-8b3c-db56142c0703" />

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

La integración entre la capa de interfaz (**Vue 3**) y el motor gráfico (**Phaser 3**) se articula mediante el componente `PhaserCanvas.vue`, encargado de crear y gestionar la instancia del juego dentro de la aplicación, y se centraliza a través de **Pinia**, que actúa como única fuente de verdad (*single source of truth*) y puente reactivo entre ambos entornos.

Mientras Vue controla la interfaz, los paneles modales y la lógica de los distintos componentes de la aplicación, Phaser gestiona la escena principal (`MapScene`) para representar el mapa 2D, renderizar los avatares, controlar el movimiento de los jugadores y detectar las colisiones con las zonas interactivas del escenario.

#### Comunicación de Vue hacia Phaser

En el momento de inicializar el juego, Vue envía la configuración inicial a Phaser mediante las `props` del componente `PhaserCanvas.vue`:

- `nom`: nombre del usuario que ha iniciado sesión.
- `color`: color elegido para el avatar.
- `posicionInicial`: coordenadas iniciales del jugador (propiedad opcional).

Estos datos se transfieren al instanciar la escena `MapScene` para configurar y posicionar el avatar del jugador local.

#### Comunicación de Phaser hacia Vue

Phaser comunica lo que ocurre dentro del mundo 2D mediante eventos personalizados que `PhaserCanvas.vue` captura y retransmite al componente padre con `emit`, además de actualizar banderas de estado en Pinia:

- `mapa-carregat`: informa de que el mapa ha finalizado su carga y envía los elementos detectados para que Vue registre las zonas en Pinia.
- `canvi-zona`: notifica cuando el avatar entra o sale de una zona interactiva (zona de clasificación, zona de contacto o recuadro de un juego). Vue actualiza la zona actual del usuario y reacciona mostrando el panel desplegable o modal correspondiente, o bien cambiando de vista.
- `posicio-jugador`: comunica las coordenadas $X$ e $Y$ actuales del avatar.

#### Sincronización en tiempo real con Socket.IO

La comunicación multijugador combina el servicio de Socket.IO, los *stores* de Pinia y la escena `MapScene`:

- **Envío de estado local:** Cuando el jugador local se desplaza, `MapScene` envía periódicamente sus coordenadas al servidor a través de Socket.IO.
- **Recepción y actualización reactiva:** Al recibir eventos del servidor (`lobby:jugadorEntró`, `lobby:jugadorMovido`, `lobby:jugadorSalió`), el cliente de Socket.IO actualiza directamente los *stores* de Pinia.
- **Renderizado e interacción en Phaser:** La escena `MapScene` observa estos cambios mediante suscripciones reactivas (`store.$subscribe` o `watch` de Vue) para instanciar, interpolar el movimiento o eliminar los *sprites* de los demás jugadores en tiempo real, así como para pausar la captura de teclado en Phaser mientras el usuario escribe en el chat.

#### Gestión del estado global mediante Pinia

Pinia almacena y comparte los datos reactivos entre todos los componentes de Vue y la escena de Phaser a través de tres *stores* principales:

- `user`: almacena los datos de sesión del jugador local (`miUsuarioId`, `nombre` / `nom` y `color` del avatar).
- `room`: gestiona el diccionario de jugadores conectados en el lobby y sus coordenadas, las zonas del mapa, la zona actual del usuario, la ocupación de cada sala, las tablas de clasificación, el estado de las videollamadas WebRTC y el panel modal activo en pantalla.
- `chat`: conserva el historial de mensajes del chat y permite compartir su contenido entre los distintos componentes de la interfaz.

De este modo, Vue dirige la interfaz y el flujo de datos de la aplicación, Phaser controla la parte visual e interactiva del mapa, Pinia mantiene sincronizado el estado compartido y Socket.IO garantiza la comunicación en tiempo real entre todos los usuarios conectados.

# Product Backlog — Pixel Plaza G6

## Resumen General del Proyecto
* **Nombre del proyecto:** Pixel Plaza G6
* **Descripción:** Proyecto transversal de Pixel Plaza
* **Metodología:** Scrum (Sprints 1, 2 y 3)
* **Equipo (Product Owners / Desarrolladores):**
  * `a25guerodmar@inspedralbes.cat`
  * `a23pauvilsor@inspedralbes.cat`
  * `a24marcarmon@inspedralbes.cat`
  * `a25ramcarmor@inspedralbes.cat`

---

## Planificación de Sprints (Milestones)

| Sprint | Fecha Inicio | Fecha Fin | Estado |
| :--- | :---: | :---: | :---: |
| **Sprint 1** | 2026-11-23 | 2026-11-30 | Cerrado |
| **Sprint 2** | 2026-11-30 | 2026-12-07 | Cerrado |
| **Sprint 3** | 2026-12-07 | 2026-12-14 | Cerrado |

---

## Historias de Usuario (User Stories) y Tareas

### Sprint 1

#### #1 - Identificador de usuario
* **Descripción:** Como usuario, quiero acceder a una pantalla principal para entrar al espacio virtual.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 3
* **Tareas:**
  * `[#15]` Parte visual menú *(Closed)*

#### #2 - Mapa de la plaza con Phaser
* **Descripción:** Como usuario, quiero visualizar un mapa 2D mediante Phaser para disponer de un espacio virtual.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 3 / 5
* **Tareas:**
  * `[#16]` Diseño del mapa con Tiled *(Closed)*
  * `[#17]` Implementación del mapa con Phaser *(Closed)*

#### #3 - Avatar y movilidad
* **Descripción:** Como usuario, quiero tener un avatar y poder moverlo mediante el teclado por el mapa.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 2 / 5
* **Tareas:**
  * `[#18]` Implementación de la movilidad del avatar *(Closed)*
  * `[#19]` Detectar entrada y salida de zonas *(Closed)*

#### #4 - Pinia
* **Descripción:** Como desarrollador, quiero configurar Pinia para gestionar el estado global de la aplicación.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 0 / 8
* **Tareas:**
  * `[#43]` Implementación de Pinia *(Closed)*

---

### Sprint 2

#### #5 - Socket.io para comunicación real entre usuarios
* **Descripción:** Como desarrollador, quiero configurar Socket.IO para permitir la comunicación en tiempo real entre usuarios.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front):** 8
* **Tareas:**
  * `[#33]` Mediante socket ver los demás usuarios *(Closed)*

#### #7 - Chat general
* **Descripción:** Como usuario, quiero disponer de un chat para comunicarme mediante mensajes de texto con otros usuarios.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front):** 5
* **Tareas:**
  * `[#62]` Crear `chatStore` en Pinia *(Closed)*
  * `[#63]` Crear `ChatPanel.vue` *(Closed)*
  * `[#64]` Conectar `App.vue` con el socket del chat *(Closed)*
  * `[#71]` Evitar que WASD mueva el avatar mientras escribes *(Closed)*

#### #10 - Juego de mesa 1 (naves)
* **Descripción:** Como usuario quiero que al entrar a la sala 2 poder jugar el juego de mesa.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front):** 8
* **Tareas:**
  * `[#47]` Crear pantalla donde el usuario podrá jugar al juego y pantalla de Resultados tras la eliminación *(Closed)*
  * `[#48]` Crear el avatar del jugador, los obstáculos y mapa, usando Vue junto con Phaser *(Closed)*
  * `[#49]` Hacer que el avatar responda a las órdenes del jugador usando las teclas *(Closed)*
  * `[#67]` Cuando el jugador entre en la sala de Juego1 del Lobby sea llevado al juego *(Closed)*

#### #22 - Gestión de zonas y salas de contacto
* **Descripción:** Como usuario, quiero saber cuándo entro en una zona de contacto y qué jugadores están en ella para poder comunicarme con ellos.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 3
* **Tareas:**
  * `[#59]` Detectar el cambio de zona y mostrarlo en el panel *(Closed)*
  * `[#60]` Guardar la zona actual en `roomStore` y mostrar quién está en ella *(Closed)*
  * `[#61]` Sincronizar la zona de cada jugador con el servidor *(Closed)*

#### #27 - Estado de los usuarios
* **Descripción:** Como usuario, quiero visualizar el estado de los demás jugadores para saber si están disponibles, en una llamada o jugando.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 2 / 3
* **Tareas:**
  * `[#44]` Funcionalidad para ver el estado de un jugador *(Closed)*

#### #28 - Gestión de varias salas
* **Descripción:** Como usuario, quiero poder elegir entre diferentes salas o espacios para acceder al lugar en el que quiero estar.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 3
* **Tareas:**
  * `[#46]` Crear `roomStore` en Pinia *(Closed)*
  * `[#50]` Mostrar la zona actual *(Closed)*
  * `[#58]` Panel lateral con los jugadores de cada zona con su aforo *(Closed)*

#### #29 - Despliegue de Pixel Plaza mediante Docker
* **Descripción:** Como desarrollador, quiero desplegar Pixel Plaza mediante Docker Compose para ejecutar la aplicación completa de forma sencilla y reproducible.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front / Back):** 2 / 2
* **Tareas:**
  * `[#65]` Tener un Docker Compose preparado para el entorno de producción *(Closed)*
  * `[#75]` Añadiendo la base de datos en entorno dev *(Closed)*

#### #30 - Configuración de Nginx
* **Descripción:** Como usuario, quiero acceder a Pixel Plaza mediante una conexión correctamente configurada para poder utilizar la aplicación y sus funcionalidades en tiempo real.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front):** 5
* **Tareas:**
  * `[#37]` Preparar el Nginx para HTTPS *(Closed)*
  * `[#38]` Crear certificados *(Closed)*

#### #31 - Despliegue con HTTPS
* **Descripción:** Como usuario, quiero acceder a Pixel Plaza mediante HTTPS para utilizar de forma segura las funcionalidades que necesitan cámara y micrófono.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front / Back):** 1 / 3 / 1
* **Tareas:**
  * `[#34]` Hacer el Docker de la aplicación *(Closed)*
  * `[#35]` Crear la configuración de Nginx *(Closed)*
  * `[#36]` Preparar el proyecto para desplegar *(Closed)*
  * `[#42]` Configuración de Docker rootless en máquina *(Closed)*
  * `[#51]` Implementar la configuración en la máquina real *(Closed)*
  * `[#53]` Subir al GitHub instrucciones al README de cómo desplegar *(Closed)*
  * `[#54]` Juntar la nueva configuración de Docker con lo que hay ya en `dev` *(Closed)*

#### #55 - Juego de mesa 2 (batalla naval)
* **Descripción:** Como usuario quiero poder jugar al minijuego de batalla naval.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front / Back):** 2 / 5 / 2
* **Tareas:**
  * `[#56]` Creación del juego en local sin Socket *(Closed)*
  * `[#66]` Invitación a otro jugador *(Closed)*
  * `[#72]` Batalla naval con Socket *(Closed)*
  * `[#73]` Integración del juego al `MapScene` con Phaser *(Closed)*

---

### Sprint 3

#### #8 - Proximidad entre usuarios
* **Descripción:** Como usuario, quiero que la aplicación detecte cuándo otros usuarios están cerca de mi avatar.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front):** 5
* **Tareas:**
  * `[#97]` Ver desplegable al acercarse a un usuario *(Closed)*
  * `[#98]` Implementación de la videollamada mediante el desplegable al aproximarse a un jugador *(Closed)*
  * `[#99]` Implementación de ver las puntuaciones de un jugador al acercarse a él *(Closed)*

#### #9 - Videollamadas mediante WebRTC
* **Descripción:** Como usuario, quiero realizar videollamadas con otros usuarios cercanos mediante WebRTC, pudiendo controlar mi cámara y micrófono.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 2 / 8
* **Tareas:**
  * `[#39]` Crear pantalla donde se harán las llamadas y comprobar su funcionamiento *(Closed)*
  * `[#40]` Comprobar la comunicación entre jugadores de forma local, haciendo pruebas *(Closed)*
  * `[#41]` Hacer que la zona de comunicación se conecte a esta pantalla y que dos jugadores se puedan comunicar *(Closed)*
  * `[#45]` Mejorar el aspecto de la página para que encaje con la estética del proyecto *(Closed)*
  * `[#74]` Hacer la configuración de la comunicación entre jugadores usando Coturn *(Closed)*
  * `[#85]` Videollamadas en el videojuego de Batalla Naval *(Closed)*

#### #11 - Indicadores de estado de usuario
* **Descripción:** Como usuario, quiero visualizar si otros usuarios están disponibles o en videollamada.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 5
* **Tareas:**
  * `[#76]` Ver el estado de cada jugador *(Closed)*
  * `[#83]` Ver el movimiento/dirección en tiempo real de los jugadores *(Closed)*

#### #12 - Gestión de desconexiones
* **Descripción:** Como usuario, quiero que los avatares dejen de aparecer cuando sus propietarios se desconecten.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 5
* **Tareas:**
  * `[#84]` Añadir un botón para abandonar Pixel Plaza *(Closed)*

#### #13 - Controles de videollamada
* **Descripción:** Como usuario, quiero poder activar y desactivar mi cámara y micrófono, así como finalizar la llamada.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 3 / 5
* **Tareas:**
  * `[#88]` Crear botones para que el jugador pueda silenciarse o apagar la cámara, y elegir a qué jugador llamar *(Closed)*
  * `[#94]` Controles de videollamada del minijuego de batalla naval *(Closed)*
  * `[#95]` Permisos en login del micro y la cámara *(Closed)*
  * `[#96]` Implementar la opción de grabar pantalla *(Closed)*

#### #14 - Gestión de salas o espacios independientes
* **Descripción:** Como usuario, quiero poder acceder a diferentes salas para interactuar en distintos espacios virtuales.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 5
* **Tareas:**
  * `[#90]` Crear salas/room y asegurar la comunicación dentro de la misma sala *(Closed)*

#### #21 - Aparición y desaparición de jugadores
* **Descripción:** Como usuario, quiero ver cuándo otro jugador entra o sale del espacio para saber quién está conectado.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 1 / 3
* **Tareas:**
  * `[#89]` Guardar usuarios conectados al servidor y emit a la hora de registrarse, enviando a los jugadores conectados *(Closed)*
  * `[#91]` Actualizar y reenviar la posición de los jugadores con `jugador:mover`, eliminar al usuario y emitir `usuario:salir` *(Closed)*
  * `[#92]` Escuchar en Phaser los eventos de jugadores y crear avatar, nombre y estado (`crearJugador`) *(Closed)*
  * `[#93]` Dibujar al jugador nuevo (`actualizarJugador`) y destruir sprite, nombre y estado al salir (`eliminarJugador`) *(Closed)*

#### #23 - Clasificación de los juegos
* **Descripción:** Como usuario, quiero consultar la clasificación de los juegos para comparar mis resultados con los de otros jugadores.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design / Front):** 2 / 2
* **Tareas:**
  * `[#77]` Pulir la base de datos para que guarde correctamente los datos del jugador sobre cada juego *(Closed)*
  * `[#79]` Crear un desplegable donde se tomen los datos de la base de datos y haya una clasificación *(Closed)*

#### #24 - Guardado de resultados de los juegos
* **Descripción:** Como usuario, quiero que mis resultados de los juegos se guarden para poder consultarlos posteriormente en la clasificación.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Front / Back):** 3 / 2
* **Tareas:**
  * `[#68]` Diseño de la BDD *(Closed)*
  * `[#69]` Implementación de la BDD en `docker-compose` *(Closed)*
  * `[#70]` Creación del `Dockerfile` y carpeta con el `init.sql` *(Closed)*
  * `[#86]` Vincular los juegos a la base de datos para guardar la información de cada jugador en cada juego *(Closed)*
  * `[#87]` Crear una tabla de clasificación y que aparezca en la zona de clasificación del Lobby *(Closed)*

#### #25 - Funcionalidades, estabilidad y despliegue (Salir de Pixel Plaza)
* **Descripción:** Como usuario, quiero poder salir de Pixel Plaza para abandonar el espacio correctamente y dejar de aparecer como conectado.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (UX / Design / Front):** 1 / 1 / 3
* **Tareas:**
  * `[#82]` Añadir un botón para abandonar Pixel Plaza *(Closed)*

#### #32 - Documentación de instalación y funcionamiento
* **Descripción:** Como desarrollador, quiero disponer de documentación del proyecto para poder instalarlo, ejecutarlo y comprender cómo se comunican sus componentes.
* **Estado:** Cerrada (`is_closed: true`) | **Puntos (Design):** 1
* **Tareas:**
  * `[#81]` Repasar la documentación, destacar el método de instalación en local y las funciones del proyecto *(Closed)*

---

## Historias de Usuario Descartadas / Fuera de Sprint (Backlog No Asignado)
* `[#20]` **Validación y gestión de errores de entrada** *(Retirada del Sprint 3)*
* `[#26]` **Gestión de errores y reconexión** *(Retirada del Sprint 3)*
* `[#57]` **Configurando el entorno dev con Docker** *(Tarea suelta sin US asociada - Sprint 2)*
```[cite: 1]

[Taiga – Pixel Plaza G6](https://tree.taiga.io/project/a25guerodmar-pixel-plaza-g6/admin/project-profile/details)

## Estado del proyecto

Proyecto en fase de desarrollo. Se está trabajando en la estructura inicial de la aplicación y en la integración de las tecnologías necesarias para conseguir el funcionamiento multijugador en tiempo real.

**URL de producción**  
Pendiente de despliegue.
