<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import SurvivorCanvas from './SurvivorCanvas.vue';
import { socket } from '../services/socket.js';

const emit = defineEmits(['salir']);
const mostrarInstrucciones = ref(true);
const tableroSurvivor = ref(null);
const segundosTranscurridos = ref(0);
const tiempoFinal = ref(null);
const clasificacion = ref([]);
const cargandoClasificacion = ref(false);
const errorClasificacion = ref('');
let intervaloCronometro = null;
let inicioPartida = 0;

function formatearTiempo(milisegundos, incluirMilisegundos = false) {
    const minutos = Math.floor(milisegundos / 60000);
    const segundos = Math.floor(milisegundos / 1000) % 60;
    const tiempo = `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}`;

    if (!incluirMilisegundos) {
        return tiempo;
    }

    return `${tiempo}.${(milisegundos % 1000).toString().padStart(3, '0')}`;
}

const tiempoFormateado = computed(() => formatearTiempo(segundosTranscurridos.value * 1000));

function iniciarPartida() {
    if (intervaloCronometro !== null) {
        return;
    }

    socket.emit('survivor:iniciar');
    iniciarCronometro();
    mostrarInstrucciones.value = false;
    tableroSurvivor.value?.iniciarPartida();
}

function iniciarCronometro() {
    inicioPartida = performance.now();
    intervaloCronometro = setInterval(() => {
        segundosTranscurridos.value = Math.floor((performance.now() - inicioPartida) / 1000);
    }, 1000);
}

function terminarPartida(milisegundos) {
    if (intervaloCronometro !== null) {
        clearInterval(intervaloCronometro);
        intervaloCronometro = null;
    }

    segundosTranscurridos.value = Math.floor(milisegundos / 1000);
    tiempoFinal.value = milisegundos;
    clasificacion.value = [];
    cargandoClasificacion.value = true;
    errorClasificacion.value = '';
    socket.emit('survivor:terminar');
}

function volverAJugar() {
    tiempoFinal.value = null;
    segundosTranscurridos.value = 0;
    clasificacion.value = [];
    cargandoClasificacion.value = false;
    errorClasificacion.value = '';
    tableroSurvivor.value?.reiniciarPartida();
    socket.emit('survivor:iniciar');
    iniciarCronometro();
}

function recibirResultadoSurvivor(resultado) {
    cargandoClasificacion.value = false;

    if (!resultado.correcte) {
        errorClasificacion.value = resultado.missatge;
        return;
    }

    tiempoFinal.value = resultado.puntuacion;
    segundosTranscurridos.value = Math.floor(resultado.puntuacion / 1000);
    clasificacion.value = resultado.clasificacion || [];
    errorClasificacion.value = resultado.missatgeClasificacion || '';
}

const tiempoFinalFormateado = computed(() => {
    return tiempoFinal.value === null
        ? ''
        : formatearTiempo(tiempoFinal.value, true);
});

onUnmounted(() => {
    if (intervaloCronometro !== null) {
        clearInterval(intervaloCronometro);
    }
    socket.off('survivor:resultado', recibirResultadoSurvivor);
});

onMounted(() => {
    socket.on('survivor:resultado', recibirResultadoSurvivor);
});
</script>

<template>
    <main class="survivor">
        <header class="barra-superior">
            <h1>Survivor</h1>
            <div class="cronometro" aria-label="Tiempo de supervivencia">{{ tiempoFormateado }}</div>
            <button type="button" class="boton-secundario boton-salir" @click="emit('salir')">
                Salir
            </button>
        </header>

        <section class="tablero" aria-label="Tablero de Survivor">
            <SurvivorCanvas
                ref="tableroSurvivor"
                @fin-partida="terminarPartida"
            />
        </section>

        <div v-if="mostrarInstrucciones" class="fondo-modal">
            <section
                class="instrucciones"
                role="dialog"
                aria-modal="true"
                aria-labelledby="titulo-instrucciones"
            >
                <p class="etiqueta">Pixel Plaza</p>
                <h2 id="titulo-instrucciones">Cómo jugar</h2>
                <p>El objetivo será esquivar obstáculos y sobrevivir el mayor tiempo posible.</p>
                <ul>
                    <li>El tablero tiene seis carriles.</li>
                    <li>Usa las flechas izquierda y derecha, o A y D, para cambiar de carril.</li>
                    <li>Los obstáculos caerán por carriles aleatorios.</li>
                    <li>Evita compartir carril con un obstáculo para no chocar.</li>
                </ul>
                <div class="acciones">
                    <button
                        type="button"
                        class="boton-secundario"
                        @click="emit('salir')"
                    >
                        Volver al lobby
                    </button>
                    <button
                        type="button"
                        class="boton-principal"
                        @click="iniciarPartida"
                    >
                        Jugar
                    </button>
                </div>
            </section>
        </div>

        <div v-if="tiempoFinal !== null" class="fondo-modal">
            <section
                class="instrucciones"
                role="dialog"
                aria-modal="true"
                aria-labelledby="titulo-resultado"
            >
                <p class="etiqueta">Partida terminada</p>
                <h2 id="titulo-resultado">Tiempo de supervivencia</h2>
                <p class="tiempo-resultado">{{ tiempoFinalFormateado }}</p>
                <section class="clasificacion">
                    <h3>Clasificación</h3>
                    <p v-if="cargandoClasificacion">Cargando clasificación...</p>
                    <p v-else-if="errorClasificacion" role="status">{{ errorClasificacion }}</p>
                    <p v-else-if="clasificacion.length === 0">Todavía no hay puntuaciones.</p>
                    <div v-else class="tabla-clasificacion">
                        <table aria-label="Clasificación de Survivor">
                            <thead>
                                <tr>
                                    <th scope="col">#</th>
                                    <th scope="col">Jugador</th>
                                    <th scope="col">Tiempo</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr v-for="(jugador, indice) in clasificacion" :key="`${jugador.username}-${indice}`">
                                    <td>{{ indice + 1 }}</td>
                                    <td>{{ jugador.username }}</td>
                                    <td>{{ formatearTiempo(Number(jugador.score_value), true) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </section>
                <div class="acciones">
                    <button
                        type="button"
                        class="boton-secundario"
                        @click="emit('salir')"
                    >
                        Volver al lobby
                    </button>
                    <button
                        type="button"
                        class="boton-principal"
                        :disabled="cargandoClasificacion"
                        @click="volverAJugar"
                    >
                        Volver a jugar
                    </button>
                </div>
            </section>
        </div>
    </main>
</template>

<style scoped>
.survivor {
    position: fixed;
    inset: 0;
    z-index: 1000;
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    overflow: hidden;
    color: var(--text);
}

.barra-superior {
    position: absolute;
    inset: 16px 20px auto;
    z-index: 2;
    pointer-events: none;
}

.barra-superior h1 {
    margin: 0;
    color: var(--accent);
    font-size: 1.4rem;
    text-shadow: 0 2px 8px #05060f;
}

.cronometro {
    position: absolute;
    top: 0;
    left: 50%;
    transform: translateX(-50%);
    font-family: 'Orbitron', sans-serif;
    font-size: 1.4rem;
    color: var(--text);
    text-shadow: 0 2px 8px #05060f;
}

.tablero {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
}

.boton-salir {
    position: absolute;
    top: 0;
    right: 0;
    pointer-events: auto;
    border-color: rgba(0, 229, 255, 0.45);
    background: rgba(5, 6, 15, 0.58);
    backdrop-filter: blur(8px);
}

.boton-salir:hover {
    background: rgba(5, 6, 15, 0.82);
}

.fondo-modal {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
    z-index: 3;
    background: rgba(3, 5, 15, 0.82);
}

.instrucciones {
    width: min(100%, 520px);
    max-height: calc(100dvh - 40px);
    overflow-y: auto;
    padding: 28px;
    border: 1px solid var(--border);
    border-radius: 14px;
    background: #0c1024;
    box-shadow: var(--glow);
}

.instrucciones h2 {
    margin: 4px 0 12px;
    color: var(--accent);
    font-size: 1.3rem;
}

.instrucciones p,
.instrucciones li {
    color: var(--text-dim);
}

.tiempo-resultado {
    color: var(--accent) !important;
    font-family: 'Orbitron', sans-serif;
    font-size: 1.8rem;
    text-align: center;
}

.etiqueta {
    margin: 0;
    color: var(--accent-2) !important;
    text-transform: uppercase;
}

.clasificacion {
    margin-top: 20px;
}

.clasificacion h3 {
    margin: 0 0 10px;
    color: var(--accent);
    font-size: 1rem;
}

.tabla-clasificacion {
    max-height: 220px;
    overflow-y: auto;
}

.tabla-clasificacion table {
    width: 100%;
    border-collapse: collapse;
    text-align: left;
}

.tabla-clasificacion th,
.tabla-clasificacion td {
    padding: 8px;
    border-bottom: 1px solid var(--border);
}

.tabla-clasificacion th {
    color: var(--text-dim);
    font-size: 0.85rem;
}

.tabla-clasificacion td:last-child,
.tabla-clasificacion th:last-child {
    text-align: right;
    font-variant-numeric: tabular-nums;
}

.instrucciones ul {
    padding-left: 20px;
    line-height: 1.7;
}

.acciones {
    display: flex;
    justify-content: flex-end;
    flex-wrap: wrap;
    gap: 10px;
    margin-top: 24px;
}

.boton-principal,
.boton-secundario {
    padding: 9px 16px;
    border-radius: 8px;
    font: inherit;
    font-weight: 600;
    cursor: pointer;
}

.boton-principal:disabled {
    cursor: wait;
    opacity: 0.6;
}

.boton-principal {
    color: #05060f;
    border: 0;
    background: var(--accent);
}

.boton-secundario {
    color: var(--text);
    border: 1px solid var(--border);
    background: transparent;
}

@media (max-width: 520px) {
    .barra-superior {
        inset: 12px 12px auto;
    }

    .barra-superior h1,
    .cronometro {
        font-size: 1rem;
    }

    .instrucciones {
        padding: 22px;
    }
}
</style>