<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import SurvivorView from './components/SurvivorView.vue';
import { socket } from './services/socket.js';
import { useUserStore } from './stores/user';
import './assets/theme.css';

const user = useUserStore();

// Control de pantallas
const mostrarMenu = ref(true);
const mostrarSurvivor = ref(false);
const mensaje = ref('');

// Datos del usuario pendientes de que el servidor los acepte
let dadesPendents = null;

// Datos del mapa
const elementsMapa = ref([]);

// Zona donde está George
const zonaActiva = ref(null);

// Conectar al servidor
onMounted(() => {
    socket.connect();

    socket.on('UserResposta', (respuesta) => {
        if (respuesta.correcte) {
            user.setUsuari(dadesPendents); // se guarda en Pinia solo si el servidor acepta
            mostrarMenu.value = false;
            mensaje.value = '';
        } else {
            mensaje.value = respuesta.missatge;
        }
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

function abrirSurvivor() {
    mostrarSurvivor.value = true;
}

function salirSurvivor() {
    mostrarSurvivor.value = false;
}

// Limpiar listener
onUnmounted(() => {
    socket.off('UserResposta');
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
                    @mapa-carregat="elementsMapa = $event"
                    @canvi-zona="zonaActiva = $event"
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

.boton-survivor {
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

.boton-survivor:hover {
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