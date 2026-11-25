# Pixel Plaza G6

**Integrantes**  
Ramses, Pau, Guery y Marc

## 1. Visión del proyecto

Pixel Plaza es una aplicación web multijugador en tiempo real que permite a los usuarios compartir un espacio virtual en 2D.

Cada usuario podrá identificarse, elegir un avatar y moverse por un mapa virtual, donde podrá ver e interactuar con otros jugadores en tiempo real.

Cuando dos o más usuarios se encuentren o se acerquen dentro del espacio virtual, podrán comunicarse mediante videollamadas, audio o chat.

El objetivo es crear un espacio virtual interactivo que permita a las personas reunirse y comunicarse de una forma dinámica.

**Público objetivo**  
[Indicad quién utilizará Pixel Plaza y en qué situaciones.]

### MVP por sprint

| Sprint | Qué se podrá hacer al terminar |
| --- | --- |
| 1 | [Funcionalidades acordadas para el primer sprint] |
| 2 | [Funcionalidades que se incorporarán en el segundo sprint] |
| 3 | [Funcionalidades que completarán el MVP final] |

### Stretch goal

[Una única ampliación que haréis si os sobra tiempo.]

## 2. Diseño UX/UI

### Flujo de usuario

[Insertad el diagrama del recorrido por la aplicación, desde que el usuario entra hasta que sale.]

### Bocetos de las pantallas

#### [Nombre de la primera pantalla]

[Insertad el boceto e indicad qué información ve el usuario y qué acciones puede realizar.]

[Repetid este subapartado para cada pantalla principal.]

### Boceto del mapa de Phaser

[Insertad el boceto del mapa y explicad qué puede hacer el usuario en cada zona.]

### Prototipo gráfico

[Enlace al prototipo cuando esté disponible.]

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
