<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import SurvivorView from './components/SurvivorView.vue';
import WebRTCLab from './components/WebRTCLab.vue';
import { socket } from './services/socket.js';
import { useUserStore } from './stores/user';
import { useRoomStore } from './stores/room';
import './assets/theme.css';
import ChatPanel from './components/ChatPanel.vue';
import { useChatStore } from './stores/chat';


// Stores de Pinia
const user = useUserStore(); // mi nombre y color
const room = useRoomStore(); // jugadores y zonas
const chat = useChatStore(); // mensajes chat


// Control de pantallas (true = login, false = mapa)
const mostrarMenu = ref(true);
const mostrarSurvivor = ref(false);
const mostrarWebRTC = ref(false);
const mensaje = ref('');

// Nombre y color pendientes de que el servidor los acepte
let dadesPendents = null;

// Zona donde estoy (la usa el cuadro verde/gris del panel)
const zonaActiva = ref(null);

// Phaser avisa de que el mapa ha cargado: guardamos las zonas en el store
function mapaCarregat(elements) {
    room.setZones(elements);
}

// Phaser avisa de que he cambiado de zona
function canviZona(zona) {
    zonaActiva.value = zona;
    room.setZonaActual(zona);    
    room.canviarZonaJugador(socket.id, zona ? zona.nom : null);
    socket.emit('jugador:zona', { zona: zona ? zona.nom : null });
}

// Enviar un mensaje de chat al servidor
function enviarMissatge(text) {
    socket.emit('chat:enviar', { text });
}

// Al arrancar: conectar y dejar escuchando los eventos
onMounted(() => {
    socket.connect();

    // Respuesta del servidor al login
    socket.on('UserResposta', (respuesta) => {
        if (respuesta.correcte) {
            user.setUsuari(dadesPendents);
            mostrarMenu.value = false;
            mensaje.value = '';
            socket.emit('jugadores:solicitar'); // pedimos quién hay ya
        } else {
            mensaje.value = respuesta.missatge;
        }
    });

    // Llega la lista de los demás; nos añadimos a nosotros a mano
    socket.on('jugadores:actuals', (data) => {
        room.setJugadors(data.jugadores);
        room.afegirJugador({
            id: socket.id,
            nom: user.nom,
            color: user.color,
            zona: room.zonaActual
        });
    });

    // Entra un jugador nuevo
    socket.on('usuario:entrar', (jugador) => {
        room.afegirJugador({ ...jugador, zona: null });
    });

    // Un jugador se desconecta (llega { id })
    socket.on('usuario:salir', (data) => {
        room.eliminarJugador(data.id);
    });

    // Un jugador cambia de zona
    socket.on('jugador:zona', (data) => {
        room.canviarZonaJugador(data.id, data.zona);
    });

    // Llega un mensaje de chat (también los tuyos)
    socket.on('chat:mensaje', (missatge) => {
        chat.afegirMissatge(missatge);
    });
});

// Se ejecuta al pulsar el botón del login
function entrar(dades) {
    dadesPendents = dades; // guardamos los datos mientras esperamos al servidor
    mensaje.value = '';

    socket.emit('User', {
        nom: dades.nom,
        color: dades.color
    });
}

function abrirSurvivor() {
    mostrarSurvivor.value = true;
}

function salirSurvivor() {
    mostrarSurvivor.value = false;
}

function abrirWebRTC() {
    mostrarWebRTC.value = true;
}

function salirWebRTC() {
    mostrarWebRTC.value = false;
}

// Limpiar listener
onUnmounted(() => {
    socket.off('UserResposta');
    socket.off('jugadores:actuals');
    socket.off('usuario:entrar');
    socket.off('usuario:salir');
    socket.off('jugador:zona');
    socket.off('chat:mensaje');
});
</script>

<template>

    <!-- PANTALLA 1: LOGIN -->
    <LoginView
        v-if="mostrarMenu"
        @confirmar="entrar"
    />

    <SurvivorView
        v-else-if="mostrarSurvivor"
        @salir="salirSurvivor"
    />

    <WebRTCLab
        v-else-if="mostrarWebRTC"
        :session-name="user.nom"
        reuse-session
        @salir="salirWebRTC"
    />

    <!-- PANTALLA 2: MAPA -->
    <main v-else class="mapa">

        <div class="contenido">

            <!-- Mapa de Phaser -->
            <section class="juego">

                <h2>
                    Bienvenido,
                    <span class="nombre">{{ user.nom }}</span>
                </h2>

                <PhaserCanvas
                    :nom="user.nom"
                    :color="user.color"
                    @mapa-carregat="mapaCarregat"
                    @canvi-zona="canviZona"
                />

            </section>

            <!-- Panel de información -->
            <aside class="panel">

                <button
                    class="boton-survivor"
                    type="button"
                    @click="abrirSurvivor"
                >
                    Jugar Survivor
                </button>
                <button
                    class="boton-webrtc"
                    type="button"
                    @click="abrirWebRTC"
                >
                    Videollamada directa
                </button>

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

                <!-- CHAT GENERAL -->
                <ChatPanel :meu-id="socket.id" @enviar="enviarMissatge" />

                <!-- CONTROLES -->
                <p class="controles">
                    Controls: WASD o Fletxes per moure's.
                </p>

            </aside>
        </div>
    </main>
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
    margin: 0 0 14px;
    font-size: 1.1rem;
    color: var(--text-dim);
}
.nombre {
    color: var(--accent);
    text-shadow: var(--glow);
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

.boton-survivor,
.boton-webrtc {
    width: 100%;
    margin-bottom: 20px;
    padding: 10px 14px;
    color: var(--bg);
    font: inherit;
    font-weight: 600;
    background: var(--accent);
    border: 0;
    border-radius: 8px;
    cursor: pointer;
}

.boton-survivor:hover,
.boton-webrtc:hover {
    filter: brightness(1.12);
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

</style>