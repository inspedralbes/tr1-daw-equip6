<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import BatallaNaval from './components/BatallaNaval.vue'
import { socket } from './services/socket.js';
import { useUserStore } from './stores/user';
import './assets/theme.css';

const user = useUserStore();

// Control de pantallas
const mostrarMenu = ref(true);
const mostrarBatalla = ref(false);
const mensaje = ref('');

// Datos del usuario pendientes de que el servidor los acepte
let dadesPendents = null;

// Datos del mapa
const elementsMapa = ref([]);

// Lista de jugadores
const jugadores = ref([]);
const idPartida = ref('');
const jugadorPendiente = ref(null);
const invitacionRecibida = ref(null);

// Zona donde está George
const zonaActiva = ref(null);

// Conectar al servidor
onMounted(() => {
    socket.connect();

    socket.on('UserResposta', (respuesta) => {
        if (respuesta.correcte) {
            user.setUsuari(dadesPendents); // se guarda en Pinia solo si el servidor acepta
            mostrarMenu.value = false;
            socket.emit('jugadores:solicitar');
            mensaje.value = '';
        } else {
            mensaje.value = respuesta.missatge;
        }
    });

    // Recibir la lista de jugadores
    socket.on('jugadores:actuals', (data) => {
        jugadores.value = data.jugadores;
    });

    // Cuando se crea la partida, enviar la invitación
    socket.on('juego:creado', (data) => {
        idPartida.value = data.id;

        socket.emit('juego:invitar', {
            idPartida: data.id,
            idJugador: jugadorPendiente.value
        });

        jugadorPendiente.value = null;
    });

    // Recibir invitaciones de otros jugadores
    socket.on('juego:invitacion', (data) => {
        invitacionRecibida.value = data;
    });

    // Cuando comienza la partida
    socket.on('juego:iniciado', (data) => {
        console.log('Partida iniciada:', data);

        idPartida.value = data.idPartida;
        invitacionRecibida.value = null;
        mostrarBatalla.value = true;
    });
 

    // Actualizar lista cuando alguien entra o sale
    socket.on('usuario:entrar', () => {
        socket.emit('jugadores:solicitar');
    });

    socket.on('usuario:salir', () => {
        socket.emit('jugadores:solicitar');
    });
});

// Enviar usuario al servidor
function entrar(dades) {
    dadesPendents = dades;
    mensaje.value = '';

    socket.emit('User', {
        nom: dades.nom,
        color: dades.color
    });
}
// Invitar a un jugador
function invitarJugador(idJugador) {
    jugadorPendiente.value = idJugador;

    socket.emit('juego:crear', {
        tipo: 'batalla-naval'
    });
}
// Aceptar invitación
function aceptarInvitacion() {
    console.log('Aceptando invitación:', invitacionRecibida.value);
    console.log('Socket conectado:', socket.connected);

    socket.emit('juego:aceptar', {
        idPartida: invitacionRecibida.value.idPartida
    });
}

// Rechazar invitación
function rechazarInvitacion() {
    invitacionRecibida.value = null;
}

// Limpiar listener
onUnmounted(() => {
    socket.off('UserResposta');
    socket.off('jugadores:actuals');
    socket.off('usuario:entrar');
    socket.off('usuario:salir');
    socket.off('juego:creado');
});
</script>

<template>

    <!-- PANTALLA 1: LOGIN -->
    <LoginView
        v-if="mostrarMenu"
        @confirmar="entrar"
    />
    <BatallaNaval 
        v-else-if="mostrarBatalla"
        :id-partida="idPartida"
        @volver="mostrarBatalla = false"
    />
    <!-- PANTALLA 2: MAPA -->
    <main v-else class="mapa">
        <div v-if="invitacionRecibida" class="invitacion">
            <h3>¡Has recibido una invitación!</h3>

            <p>{{ invitacionRecibida.nom }} te invita a jugar.</p>

            <div class="botones-invitacion">
                <button @click="aceptarInvitacion">Aceptar</button>
                <button @click="rechazarInvitacion">Rechazar</button>
            </div>
        </div>

        <div class="contenido">

            <!-- Mapa de Phaser -->
            <section class="juego">

                <h2>
                    Bienvenido,
                    <span class="nombre">{{ user.nom }}</span>
                </h2>

                <button @click="mostrarBatalla = true">
                    ⚓ Probar Batalla Naval
                </button>

                <PhaserCanvas
                    :nom="user.nom"
                    :color="user.color"
                    @mapa-carregat="elementsMapa = $event"
                    @canvi-zona="zonaActiva = $event"
                />

            </section>

            <!-- Panel de información -->
            <aside class="panel">

                <!-- ESTADO DE PROXIMIDAD -->
                <h3>Estat de Proximitat</h3>

                <!-- George está dentro de una sala -->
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

                <!-- George está en el pasillo -->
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
                        {{ jugador.nom }}

                        <button @click="invitarJugador(jugador.id)">
                            Invitar
                        </button>
                    </li>
                </ul>

                <p v-if="jugadores.length === 0">
                    No hay otros jugadores conectados.
                </p>

                <!-- OBJETOS DEL MAPA -->
                <h3 class="titulo-objetos">
                    Objetos del Mapa (Tiled)
                </h3>

                <p
                    v-if="elementsMapa.length === 0"
                    class="cargando"
                >
                    Cargando objetos...
                </p>

                <ul>

                    <li
                        v-for="(el, i) in elementsMapa"
                        :key="i"
                    >

                        <strong>[{{ el.tipus }}]</strong>
                        {{ el.nom }}

                        <span
                            v-if="el.tipus === 'Zona' && el.aforament !== undefined"
                        >
                            (Máx. {{ el.aforament }} pers.)
                        </span>

                    </li>

                </ul>

                <!-- CONTROLES -->
                <p class="controles">
                    Controls: WASD o Fletxes per moure en George.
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

/* Zona activa */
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

/* Zona común */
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

/* Título de objetos */
.titulo-objetos {
    margin-top: 20px !important;
}

/* Controles */
.controles {
    margin-top: 16px;
    font-size: 12px;
    color: var(--text-dim);
}

/* Cargando */
.cargando {
    color: var(--text-dim);
    animation: pulso 1.4s ease-in-out infinite;
}

@keyframes pulso {
    50% {
        opacity: 0.4;
    }
}

</style>