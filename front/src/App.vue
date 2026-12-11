<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import BatallaNaval from './components/BatallaNaval.vue';
import SurvivorView from './components/SurvivorView.vue';
import WebRTCLab from './components/WebRTCLab.vue';
import { socket } from './services/socket.js';
import { useUserStore } from './stores/user';
import { useRoomStore } from './stores/room';
import './assets/theme.css';
import ChatPanel from './components/ChatPanel.vue';
import { useChatStore } from './stores/chat';
import { formatearTiempo } from './utils/formatoPuntuaciones.js';


// Stores de Pinia
const user = useUserStore(); // mi nombre y color
const room = useRoomStore(); // jugadores y zonas
const chat = useChatStore(); // mensajes chat


// Control de pantallas (true = login, false = mapa)
const mostrarMenu = ref(true);
const mostrarBatalla = ref(false);
const mostrarSurvivor = ref(false);
const mostrarWebRTC = ref(false);
const invitacionLlamada = ref(null);
const llamadaPendiente = ref(null);
const mensaje = ref('');
const entradaPendiente = ref(null);

// Nombre y color pendientes de que el servidor los acepte
let dadesPendents = null;

// Datos del mapa
const elementsMapa = ref([]);

// Lista de jugadores
const jugadores = ref([]);
const idPartida = ref('');
const idOponente = ref('');
const jugadorPendiente = ref(null);
const invitacionRecibida = ref(null);
const accesoBatallaNavalConfirmado = ref(false);

// Zona donde está George
// Zona donde estoy (la usa el cuadro verde/gris del panel)
const zonaActiva = ref(null);
const mostrarPanelClasificacion = ref(false);
const clasificaciones = ref([]);
const cargandoClasificaciones = ref(false);
const errorClasificaciones = ref('');
const mostrarRankingJugador = ref(false);
const rankingJugador = ref([]);
const nombreJugadorRanking = ref('');
const cargandoRankingJugador = ref(false);
const errorRankingJugador = ref('');

function normalizarNombre(nombre) {
    return String(nombre || '')
        .trim()
        .toLowerCase()
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '');
}

function esZonaClasificacion(nombre) {
    const nombreNormalizado = normalizarNombre(nombre);
    return nombreNormalizado === 'classificacion' || nombreNormalizado === 'classificacio';
}

// Comprobar si estoy dentro de la zona de Batalla Naval
const dentroBatallaNaval = computed(() => {
    return zonaActiva.value?.nomJoc === 'Batalla Naval';
});
const dentroZonaClasificacion = computed(() => (
    esZonaClasificacion(zonaActiva.value?.nom)
));
const mostrarPanelBatallaNaval = computed(() => {
    return dentroBatallaNaval.value && accesoBatallaNavalConfirmado.value;
});

function abrirPanelClasificacion() {
    if (!dentroZonaClasificacion.value) {
        return;
    }

    mostrarPanelClasificacion.value = true;
    cargandoClasificaciones.value = true;
    errorClasificaciones.value = '';
    socket.emit('clasificaciones:solicitar');
}

function recibirClasificaciones(respuesta) {
    cargandoClasificaciones.value = false;

    if (!respuesta.correcte) {
        errorClasificaciones.value = respuesta.missatge;
        clasificaciones.value = [];
        return;
    }

    clasificaciones.value = respuesta.clasificaciones || [];
}

function solicitarRankingJugador(datos) {
    nombreJugadorRanking.value = datos.nom;
    rankingJugador.value = [];
    mostrarRankingJugador.value = true;
    cargandoRankingJugador.value = true;
    errorRankingJugador.value = '';

    socket.emit('jugador:clasificaciones:solicitar', {
        nom: datos.nom
    });
}

function recibirRankingJugador(respuesta) {
    cargandoRankingJugador.value = false;

    if (!respuesta.correcte) {
        errorRankingJugador.value = respuesta.missatge;
        rankingJugador.value = [];
        return;
    }

    rankingJugador.value = respuesta.clasificaciones || [];
}

function formatearPuntuacion(juego, puntuacion) {
    const valor = Number(puntuacion);
    return juego === 'spaceship'
        ? formatearTiempo(valor, true)
        : valor.toLocaleString('es-ES');
}

// Phaser avisa de que el mapa ha cargado: guardamos las zonas en el store
function mapaCarregat(elements) {
    room.setZones(elements);
}

// Phaser avisa de que he cambiado de zona
function canviZona(zona) {
    zonaActiva.value = zona;
    room.setZonaActual(zona);
    room.canviarZonaJugador(socket.id, zona ? zona.nom : null);

    socket.emit('jugador:zona', {
        zona: zona ? zona.nom : null
    });

    const nomZona = normalizarNombre(zona?.nom);
    const nomJoc = normalizarNombre(zona?.nomJoc);

    let estado = 'disponible';

    if (nomZona === 'sala de reunions' || nomZona === 'sala de reuniones') {
        estado = 'videollamada';
    } else if (
        nomJoc === 'survivor' ||
        nomZona === 'survivor' ||
        nomJoc === 'batalla naval' ||
        nomZona === 'batalla naval'
    ) {
        estado = 'jugando';
    }

    // Actualizar mi estado en la barra lateral
    const miJugador = jugadores.value.find(j => j.id === socket.id);

    if (miJugador) {
        miJugador.estado = estado;
    }

    // Actualizar el estado en Phaser
    socket.emit('jugador:estado', estado);

    accesoBatallaNavalConfirmado.value = false;
    mostrarPanelClasificacion.value = false;

    if (!zona) {
        entradaPendiente.value = null;
        return;
    }

    if (esZonaClasificacion(nomZona)) {
        entradaPendiente.value = null;
        abrirPanelClasificacion();
    } else if (nomJoc === 'batalla naval' || nomZona === 'batalla naval') {
        entradaPendiente.value = {
            pantalla: 'batalla-naval',
            nombre: 'Batalla Naval'
        };
    } else if (nomJoc === 'survivor' || nomZona === 'survivor') {
        entradaPendiente.value = {
            pantalla: 'survivor',
            nombre: 'Survivor'
        };
    } else if (nomZona === 'sala de reunions' || nomZona === 'sala de reuniones') {
        entradaPendiente.value = {
            pantalla: 'webrtc',
            nombre: 'Sala de reuniones'
        };
    } else {
        entradaPendiente.value = null;
    }
}

function confirmarEntrada() {
    if (entradaPendiente.value?.pantalla === 'batalla-naval') {
        accesoBatallaNavalConfirmado.value = true;
    } else if (entradaPendiente.value?.pantalla === 'survivor') {
        mostrarSurvivor.value = true;
    } else if (entradaPendiente.value?.pantalla === 'webrtc') {
        mostrarWebRTC.value = true;
    }

    entradaPendiente.value = null;
}

function cancelarEntrada() {
    entradaPendiente.value = null;
}

// Enviar un mensaje de chat al servidor
function enviarMissatge(text) {
    socket.emit('chat:enviar', { text });
}

function handleSocketConnect() {
    if (mostrarMenu.value) {
        mensaje.value = '';
    }
}

function handleSocketConnectError(error) {
    if (mostrarMenu.value) {
        mensaje.value = `No se pudo conectar al servidor${error?.message ? `: ${error.message}` : '.'}`;
    }
}
function handleUserResposta(respuesta) {
    if (respuesta.correcte) {
        user.setUsuari(dadesPendents);
        mostrarMenu.value = false;
        mensaje.value = '';
        socket.emit('jugadores:solicitar');
    } else {
        mensaje.value = respuesta.missatge;
    }
}

// Lista de jugadores
function handleJugadoresActuals(data) {
    jugadores.value = data.jugadores;

    room.setJugadors(data.jugadores);
    room.afegirJugador({
        id: socket.id,
        nom: user.nom,
        color: user.color,
        zona: room.zonaActual
    });
}
// Crear partida e invitar
function handleJuegoCreado(data) {
    idPartida.value = data.id;

    socket.emit('juego:invitar', {
        idPartida: data.id,
        idJugador: jugadorPendiente.value
    });

    jugadorPendiente.value = null;
}
// Recibir invitación
function handleJuegoInvitacion(data) {
    invitacionRecibida.value = data;
}
function handleLlamadaInvitacion(data) {
    invitacionLlamada.value = data;
}

function handleLlamadaEstado(data) {
    if (llamadaPendiente.value) {
        llamadaPendiente.value.llamadaId = data.llamadaId;
    }
}
function handleLlamadaRespuesta(data) {
    if (data.aceptada) {
        llamadaPendiente.value.llamadaId = data.llamadaId;
        llamadaPendiente.value.aceptada = true;

        mostrarWebRTC.value = true;
    } else {
        llamadaPendiente.value = null;
    }
}
function aceptarLlamada() {
    const invitacion = invitacionLlamada.value;

    if (!invitacion) return;

    socket.emit('llamada:responder', {
        llamadaId: invitacion.llamadaId,
        aceptada: true
    });

    llamadaPendiente.value = {
        llamadaId: invitacion.llamadaId,
        opponentId: invitacion.remitenteId,
        role: 'callee'
    };

    invitacionLlamada.value = null;
    mostrarWebRTC.value = true;
}
function rechazarLlamada() {
    const invitacion = invitacionLlamada.value;

    if (!invitacion) return;

    socket.emit('llamada:responder', {
        llamadaId: invitacion.llamadaId,
        aceptada: false
    });

    invitacionLlamada.value = null;
}
// Comenzar partida
function handleJuegoIniciado(data) {
    idPartida.value = data.idPartida;
    idOponente.value = data.idOponente;
    invitacionRecibida.value = null;
    mostrarBatalla.value = true;
}
// Cuando entra un jugador
function handleUsuarioEntrar(jugador) {
    socket.emit('jugadores:solicitar');
    room.afegirJugador({ ...jugador, zona: null });
}
// Cuando sale un jugador
function handleUsuarioSalir(data) {
    socket.emit('jugadores:solicitar');
    room.eliminarJugador(data.id);
}
// Cambios de zona y estado de los jugadores
function handleJugadorZona(data) {
    room.canviarZonaJugador(data.id, data.zona);

    const jugador = jugadores.value.find(j => j.id === data.id);

    if (jugador) {
        jugador.estado = data.estado;
    }
}
// Mensajes del chat
function handleChatMensaje(missatge) {
    chat.afegirMissatge(missatge);
}
// Al arrancar: conectar y dejar escuchando los eventos
onMounted(() => {
    socket.on('connect', handleSocketConnect);
    socket.on('connect_error', handleSocketConnectError);
    socket.connect();

    socket.on('UserResposta', handleUserResposta);

    socket.on('jugadores:actuals', handleJugadoresActuals);

    socket.on('juego:creado', handleJuegoCreado);

    socket.on('juego:invitacion', handleJuegoInvitacion);

    socket.on('juego:iniciado', handleJuegoIniciado);

    socket.on('usuario:entrar', handleUsuarioEntrar);

    socket.on('usuario:salir', handleUsuarioSalir);

    socket.on('jugador:zona', handleJugadorZona);

    socket.on('chat:mensaje', handleChatMensaje);

    socket.on('clasificaciones:resultado', recibirClasificaciones);

    socket.on('jugador:clasificaciones:resultado', recibirRankingJugador);

    socket.on('llamada:invitacion', handleLlamadaInvitacion);

    socket.on('llamada:estado', handleLlamadaEstado);

    socket.on('llamada:responder', handleLlamadaRespuesta);
});

// Se ejecuta al pulsar el botón del login
function entrar(dades) {
    dadesPendents = dades;
    mensaje.value = '';

    socket.emit('User', {
        nom: dades.nom,
        color: dades.color,
        room: dades.room
    });
}
// Abandonar el espacio y volver al login
function sortir() {
    socket.disconnect();

    user.reset();
    room.reset();
    chat.reset();

    zonaActiva.value = null;
    mensaje.value = '';
    dadesPendents = null;
    mostrarMenu.value = true; // vuelve al login

    socket.connect();         // reconecta para poder volver a entrar
}

// Invitar a un jugador
function invitarJugador(idJugador) {
    jugadorPendiente.value = idJugador;

    socket.emit('juego:crear', {
        tipo: 'batalla-naval'
    });
}

// Solicitar una videollamada a otro jugador
function solicitarVideollamada(datos) {
    llamadaPendiente.value = {
        opponentId: datos.destinatarioId,
        role: 'caller'
    };
    socket.emit('llamada:solicitar', {
        destinatarioId: datos.destinatarioId
    });
}
// Aceptar invitación
function aceptarInvitacion() {
    socket.emit('juego:aceptar', {
        idPartida: invitacionRecibida.value.idPartida
    });
}

// Rechazar invitación
function rechazarInvitacion() {
    invitacionRecibida.value = null;
}

function salirAlLobby() {
    mostrarBatalla.value = false;
    mostrarSurvivor.value = false;
    mostrarWebRTC.value = false;
    mostrarPanelClasificacion.value = false;
    entradaPendiente.value = null;
    zonaActiva.value = null;
    room.setZonaActual(null);
    room.canviarZonaJugador(socket.id, null);
    socket.emit('jugador:zona', { zona: null });
    
    const miJugador = jugadores.value.find(j => j.id === socket.id);
    if (miJugador) miJugador.estado = 'disponible';
    socket.emit('jugador:estado', 'disponible');
}

// Limpiar listener
onUnmounted(() => {
    socket.off('connect', handleSocketConnect);
    socket.off('connect_error', handleSocketConnectError);
    socket.off('UserResposta', handleUserResposta);
    socket.off('jugadores:actuals', handleJugadoresActuals);
    socket.off('usuario:entrar', handleUsuarioEntrar);
    socket.off('usuario:salir', handleUsuarioSalir);
    socket.off('juego:creado', handleJuegoCreado);
    socket.off('juego:invitacion', handleJuegoInvitacion);
    socket.off('juego:iniciado', handleJuegoIniciado);
    socket.off('jugador:zona', handleJugadorZona);
    socket.off('chat:mensaje', handleChatMensaje);
    socket.off('clasificaciones:resultado', recibirClasificaciones);
    socket.off('jugador:clasificaciones:resultado', recibirRankingJugador);
    socket.off('llamada:invitacion', handleLlamadaInvitacion);
    socket.off('llamada:estado', handleLlamadaEstado);
    socket.off('llamada:responder', handleLlamadaRespuesta);
});
</script>

<template>

    <!-- PANTALLA 1: LOGIN -->
    <LoginView
        v-if="mostrarMenu"
        :mensaje="mensaje"
        @confirmar="entrar"
    />
    <BatallaNaval 
        v-else-if="mostrarBatalla"
        :id-partida="idPartida"
        :id-oponente="idOponente"
        @volver="salirAlLobby"
    />

    <SurvivorView
        v-else-if="mostrarSurvivor"
        @salir="salirAlLobby"
    />

    <WebRTCLab
        v-else-if="mostrarWebRTC"
        :session-name="user.nom"
        reuse-session
        @salir="salirAlLobby"
        :call-id="llamadaPendiente?.llamadaId"
        :opponent-id="llamadaPendiente?.opponentId"
        :call-role="llamadaPendiente?.role"
    />

    <!-- PANTALLA 2: MAPA -->
    <main v-else class="mapa">
        <!-- VENTANA DE INVITACIONES -->
        <div v-if="mostrarPanelBatallaNaval" class="ventana-invitaciones">
            <h3>⚓ Batalla Naval</h3>

            <p>Selecciona un jugador para invitarlo:</p>

            <ul>
                <li v-for="jugador in jugadores" :key="jugador.id">
                    {{ jugador.nom }}

                    <button
                        v-if="jugador.id !== socket.id"
                        @click="invitarJugador(jugador.id)"
                    >
                        Invitar
                    </button>
                </li>
            </ul>

            <p v-if="jugadores.length === 0">
                No hay otros jugadores conectados.
            </p>
        </div>
        <div class="contenido">

            <!-- Mapa de Phaser -->
            <section class="juego">

                <div class="cabecera">
                    <!-- Mensaje bienvenida-->
                    <h2>
                        Bienvenido,
                        <span class="nombre">{{ user.nom }}</span>
                    </h2>

                    <!-- Botón para salir -->
                    <button class="btn-sortir" @click="sortir">
                        Abandonar Pixel Plaza
                    </button>
                </div>

                <PhaserCanvas
                    :nom="user.nom"
                    :color="user.color"
                    @mapa-carregat="mapaCarregat"
                    @canvi-zona="canviZona"
                    @solicitar-videollamada="solicitarVideollamada"
                    @solicitar-ranking-jugador="solicitarRankingJugador"
                />

            </section>

            <!-- Chat general-->
            <aside class="panel chat-lateral">
                <ChatPanel :meu-id="socket.id" @enviar="enviarMissatge" />
            </aside>

            <!-- Panel de información -->
            <aside class="panel">

                <!-- ESTADO DE PROXIMIDAD -->
                <h3>Estat de Proximitat</h3>

                <!-- Estoy dentro de una zona -->
                <div
                    v-if="zonaActiva"
                    class="zona-activa"
                >
                    <strong>
                        Dins de: {{ zonaActiva.nom }}
                    </strong>

                    <p>
                        Àudio de sala actiu (llest per Fase 4)
                    </p>
                </div>

                <!-- Estoy en el pasillo -->
                <div
                    v-else
                    class="zona-comuna"
                >
                    <strong>Passadís / Zona comuna</strong>

                    <p>
                        Sense conversa activa
                    </p>
                </div>

                <!-- JUGADORES CONECTADOS -->
                <h3>Jugadores conectados</h3>

                <ul>
                    <li v-for="jugador in jugadores" :key="jugador.id">
                        <span
                            class="estado-circulo"
                            :class="jugador.estado || 'disponible'"
                        ></span>

                        {{ jugador.nom }}

                        <small>
                            {{
                                jugador.estado === 'videollamada'
                                    ? 'En videollamada'
                                    : jugador.estado === 'jugando'
                                        ? 'Jugando'
                                        : 'Disponible'
                            }}
                        </small>
                    </li>
                </ul>

                <p v-if="jugadores.length === 0">
                    No hay otros jugadores conectados.
                </p>

                <!-- OBJETOS DEL MAPA -->
                <!-- JUGADORES POR ZONA -->
                <h3 class="titulo-objetos">
                    Jugadors ({{ room.totalJugadors }})
                </h3>

                <!-- Una caja por cada zona del mapa -->
                <div
                    v-for="z in room.zonesAmbOcupacio"
                    :key="z.nom"
                    class="zona-item"
                >
                    <strong>{{ z.nom }}</strong>

                    <!-- Contador: "3/8" si hay aforo, "3" si no; rojo si está llena -->
                    <span :class="{ plena: z.plena }">
                        {{ z.ocupants.length }}<template v-if="z.aforament">/{{ z.aforament }}</template>
                    </span>

                    <!-- Nombres de quien está dentro -->
                    <ul>
                        <li v-for="j in z.ocupants" :key="j.id">
                            {{ j.nom }}
                        </li>
                    </ul>
                </div>

                <!-- Jugadores que no están en ninguna zona -->
                <div class="zona-item">
                    <strong>Passadís</strong>
                    <span>{{ room.jugadorsAlPassadis.length }}</span>

                    <ul>
                        <li v-for="j in room.jugadorsAlPassadis" :key="j.id">
                            {{ j.nom }}
                        </li>
                    </ul>
                </div>

                <!-- CONTROLES -->
                <p class="controles">
                    Controls: WASD o Fletxes per moure's.
                </p>

            </aside>
        </div>
    </main>
    <div
        v-if="mostrarPanelClasificacion"
        class="fondo-entrada"
        @click.self="mostrarPanelClasificacion = false"
    >
        <section
            class="ventana-invitaciones ventana-clasificacion"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-clasificacion"
        >
            <header class="cabecera-clasificacion">
                <h3 id="titulo-clasificacion">Clasificaciones</h3>
                <button
                    type="button"
                    class="boton-cerrar-clasificacion"
                    aria-label="Cerrar clasificación"
                    @click="mostrarPanelClasificacion = false"
                >
                    ×
                </button>
            </header>

            <p v-if="cargandoClasificaciones" role="status">
                Cargando clasificaciones...
            </p>
            <p v-else-if="errorClasificaciones" role="alert">
                {{ errorClasificaciones }}
            </p>
            <div v-else-if="clasificaciones.length">
                <details
                    v-for="(juego, indice) in clasificaciones"
                    :key="juego.slug"
                    class="seccion-clasificacion"
                    :open="indice === 0"
                >
                    <summary>{{ juego.name }}</summary>
                    <p v-if="juego.puntuaciones.length === 0" class="sin-puntuaciones">
                        Todavía no hay puntuaciones para este juego.
                    </p>
                    <div v-else class="tabla-lobby">
                        <table>
                            <thead>
                                <tr>
                                    <th scope="col">#</th>
                                    <th scope="col">Jugador</th>
                                    <th scope="col">
                                        {{
                                            juego.slug === 'spaceship'
                                                ? 'Tiempo'
                                                : juego.slug === 'battleship'
                                                    ? 'Victorias'
                                                    : 'Puntos'
                                        }}
                                    </th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="(puntuacion, posicion) in juego.puntuaciones"
                                    :key="`${juego.slug}-${puntuacion.username}`"
                                >
                                    <td>{{ posicion + 1 }}</td>
                                    <td>{{ puntuacion.username }}</td>
                                    <td class="valor-puntuacion">
                                        {{ formatearPuntuacion(juego.slug, puntuacion.score_value) }}
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </details>
            </div>
            <p v-else>No hay juegos disponibles.</p>
        </section>
    </div>
        <!-- RANKING DEL JUGADOR INSPECCIONADO -->
    <div
        v-if="mostrarRankingJugador"
        class="fondo-entrada"
        @click.self="mostrarRankingJugador = false"
    >
        <section class="ventana-invitaciones ventana-clasificacion">
            <header class="cabecera-clasificacion">
                <h3>Ranking de {{ nombreJugadorRanking }}</h3>
                <button
                    class="boton-cerrar-clasificacion"
                    @click="mostrarRankingJugador = false"
                >
                    ×
                </button>
            </header>
            <p v-if="cargandoRankingJugador" role="status">
                Cargando puntuaciones...
            </p>

            <p v-else-if="errorRankingJugador" role="alert">
                {{ errorRankingJugador }}
            </p>

            <div v-else-if="rankingJugador.length" class="tabla-lobby">
                <table>
                    <thead>
                        <tr>
                            <th>Juego</th>
                            <th>Puntuación</th>
                        </tr>
                    </thead>
                    <tbody>
                        <tr v-for="juego in rankingJugador" :key="juego.slug">
                            <td>{{ juego.name }}</td>
                            <td class="valor-puntuacion">
                                {{ formatearPuntuacion(juego.slug, juego.score_value) }}
                            </td>
                        </tr>
                    </tbody>
                </table>
            </div>

            <p v-else>
                Este jugador todavía no tiene puntuaciones registradas.
            </p>
        </section>
    </div>
    <div
        v-if="entradaPendiente"
        class="fondo-entrada"
        @click.self="cancelarEntrada"
        @keydown.esc.window="cancelarEntrada"
    >
        <section
            class="confirmacion-entrada"
            role="dialog"
            aria-modal="true"
            aria-labelledby="titulo-confirmacion-entrada"
            aria-describedby="descripcion-confirmacion-entrada"
        >
            <h2 id="titulo-confirmacion-entrada">¿Quieres entrar?</h2>
            <p id="descripcion-confirmacion-entrada">
                Has entrado en {{ entradaPendiente.nombre }}. ¿Confirmas que quieres acceder?
            </p>
            <div class="botones-entrada">
                <button type="button" @click="confirmarEntrada">Entrar</button>
                <button type="button" @click="cancelarEntrada">Quedarme en el lobby</button>
            </div>
        </section>
    </div>
    <!-- VENTANA DE INVITACIÓN -->
     <div v-if="invitacionRecibida" class="fondo-invitacion"></div>
    <div v-if="invitacionRecibida" class="invitacion">
        <h3>🎮 ¡Has recibido una invitación!</h3>

        <p>{{ invitacionRecibida.nom }} te invita a jugar a:</p>
        <h2>
            {{ invitacionRecibida.tipo === 'batalla-naval' ? '⚓ Batalla Naval' : invitacionRecibida.tipo }}
        </h2>

        <div class="botones-invitacion">
            <button @click="aceptarInvitacion">Aceptar</button>
            <button @click="rechazarInvitacion">Rechazar</button>
        </div>
    </div>
        <!-- VENTANA DE INVITACIÓN DE VIDEOLLAMADA -->
    <div v-if="invitacionLlamada" class="fondo-invitacion"></div>

    <div v-if="invitacionLlamada" class="invitacion">
        <h3>📹 Videollamada entrante</h3>

        <p>
            {{ invitacionLlamada.nombreRemitente }} quiere hacer una videollamada contigo.
        </p>

        <div class="botones-invitacion">
            <button @click="aceptarLlamada">Aceptar</button>
            <button @click="rechazarLlamada">Rechazar</button>
        </div>
    </div>
</template>

<style scoped>

.mapa {
    min-height: 100vh;
    padding: 24px;
}
.contenido {
    display: flex;
    gap: 24px;
    align-items: flex-start;
    justify-content: center;
    flex-wrap: wrap;
}
.juego {
    flex: 1;
    min-width: 300px;
}
.juego h2 {
    margin: 0;
    font-size: 1.1rem;
    color: var(--text-dim);
}
.nombre {
    color: var(--accent);
    text-shadow: var(--glow);
}
.chat-lateral {
    width: 300px;
}
.panel {
    width: 280px;
    min-width: 260px;
    padding: 18px;
    background: var(--surface);
    backdrop-filter: blur(10px);
    border: 1px solid var(--border);
    border-radius: 12px;
    box-shadow: var(--glow);
}
.panel h3 {
    margin: 0 0 12px;
    font-size: 0.9rem;
    color: var(--accent);
}

.panel ul {
    margin: 0;
    padding: 0;
    list-style: none;
}
.panel li {
    margin-bottom: 8px;
    padding-bottom: 8px;
    border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}
.panel strong {
    color: var(--accent-2);
}
.zona-activa {
    background: #065f46;
    border: 2px solid #10b981;
    padding: 14px;
    border-radius: 8px;
}
.zona-activa p {
    margin: 6px 0 0;
    font-size: 13px;
    color: #a7f3d0;
}
.zona-comuna {
    background: #334155;
    padding: 14px;
    border-radius: 8px;
}
.zona-comuna p {
    margin: 6px 0 0;
    font-size: 13px;
    color: #cbd5e1;
}
.titulo-objetos {
    margin-top: 20px !important;
}
.zona-item {
    margin-bottom: 12px;
}
.zona-item > span {
    float: right;
    color: var(--text-dim);
}
.zona-item > span.plena {
    color: #ef4444;
    font-weight: bold;
}
.controles {
    margin-top: 16px;
    font-size: 12px;
    color: var(--text-dim);
}

/* Ventana de invitaciones */
.ventana-invitaciones {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 320px;
    padding: 20px;
    background: var(--surface);
    border: 2px solid var(--accent);
    border-radius: 12px;
    box-shadow: var(--glow);
    z-index: 1000;
}

.ventana-invitaciones h3 {
    margin-top: 0;
    color: var(--accent);
}

.ventana-invitaciones ul {
    padding: 0;
    list-style: none;
}

.ventana-invitaciones li {
    display: flex;
    justify-content: space-between;
    align-items: center;
    margin-bottom: 10px;
}

.ventana-invitaciones button {
    padding: 6px 12px;
    background: var(--accent);
    border: 0;
    border-radius: 6px;
    cursor: pointer;
}

/* Ventana emergente de invitación */
.invitacion {
    position: fixed;
    top: 50%;
    left: 50%;
    transform: translate(-50%, -50%);
    width: 340px;
    padding: 22px;
    background: var(--surface);
    border: 2px solid var(--accent);
    border-radius: 14px;
    box-shadow: var(--glow);
    text-align: center;
    z-index: 2000;
}

.invitacion h3 {
    margin-top: 0;
    color: var(--accent);
}

.invitacion p {
    color: var(--text-dim);
}

.botones-invitacion {
    display: flex;
    justify-content: center;
    gap: 12px;
    margin-top: 20px;
}

.botones-invitacion button {
    padding: 9px 18px;
    border: none;
    border-radius: 7px;
    cursor: pointer;
    font-weight: bold;
}

.botones-invitacion button:first-child {
    background: var(--accent);
    color: var(--bg);
}

.botones-invitacion button:last-child {
    background: #475569;
    color: white;
}
.fondo-invitacion {
    position: fixed;
    top: 0;
    left: 0;
    width: 100%;
    height: 100%;
    background: rgba(0, 0, 0, 0.45);
    z-index: 1999;
}

.fondo-entrada {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 16px;
    background: rgba(0, 0, 0, 0.55);
    z-index: 1500;
}

.confirmacion-entrada {
    width: min(100%, 380px);
    padding: 22px;
    background: var(--surface);
    border: 2px solid var(--accent);
    border-radius: 14px;
    box-shadow: var(--glow);
    text-align: center;
}

.confirmacion-entrada h2 {
    margin-top: 0;
    color: var(--accent);
}

.confirmacion-entrada p {
    color: var(--text-dim);
}

.botones-entrada {
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    gap: 12px;
    margin-top: 20px;
}

.ventana-clasificacion {
    width: min(100%, 720px);
    max-height: calc(100dvh - 40px);
    overflow-y: auto;
    text-align: left;
}

.cabecera-clasificacion {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    margin-bottom: 16px;
}

.ventana-invitaciones .boton-cerrar-clasificacion {
    padding: 2px 10px;
    border: 1px solid var(--border);
    background: transparent;
    color: var(--text);
}

.seccion-clasificacion {
    margin-bottom: 10px;
    border: 1px solid var(--border);
    border-radius: 10px;
}

.seccion-clasificacion summary {
    display: flex;
    padding: 14px 16px;
    color: var(--accent);
    font-weight: 700;
    cursor: pointer;
}

.sin-puntuaciones {
    padding: 0 16px;
    color: var(--text-dim);
}

.tabla-lobby {
    max-height: 320px;
    overflow: auto;
    padding: 0 16px 12px;
}

.tabla-lobby table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
}

.tabla-lobby th,
.tabla-lobby td {
    padding: 9px 8px;
    border-bottom: 1px solid var(--border);
}

.tabla-lobby th {
    color: var(--text-dim);
    font-size: 0.85rem;
}

.tabla-lobby .valor-puntuacion {
    text-align: right;
    font-variant-numeric: tabular-nums;
}

.botones-entrada button {
    padding: 9px 16px;
    color: var(--bg);
    font: inherit;
    font-weight: 600;
    background: var(--accent);
    border: 0;
    border-radius: 7px;
    cursor: pointer;
}

.botones-entrada button:last-child {
    color: white;
    background: #475569;
}

.botones-entrada button:focus-visible {
    outline: 3px solid white;
    outline-offset: 3px;
}
.estado-circulo {
    display: inline-block;
    width: 9px;
    height: 9px;
    border-radius: 50%;
    margin-right: 6px;
}

.estado-circulo.disponible {
    background: #22c55e;
}

.estado-circulo.videollamada {
    background: #3b82f6;
}

.estado-circulo.jugando {
    background: #f97316;
}

.panel li small {
    display: block;
    margin-left: 18px;
    color: var(--text-dim);
}
.cabecera {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    margin-bottom: 14px;
}
.btn-sortir {
    padding: 8px 14px;
    background: transparent;
    color: #ef4444;
    border: 1px solid #ef4444;
    border-radius: 8px;
    font-family: inherit;
    font-size: 14px;
    cursor: pointer;
}
.btn-sortir:hover {
    background: #ef4444;
    color: var(--bg);
}
</style>