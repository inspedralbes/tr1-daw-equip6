<script setup>
import { computed, onUnmounted, ref } from 'vue';
import SurvivorCanvas from './SurvivorCanvas.vue';

const emit = defineEmits(['salir']);
const mostrarInstrucciones = ref(true);
const tableroSurvivor = ref(null);
const milisegundosTranscurridos = ref(0);
const segundosTranscurridos = ref(0);
const tiempoFinal = ref(null);
let intervaloCronometro = null;
let inicioPartida = 0;

const tiempoFormateado = computed(() => {
    const minutos = Math.floor(segundosTranscurridos.value / 60);
    const segundos = segundosTranscurridos.value % 60;
    const minutosFormateados = minutos.toString().padStart(2, '0');
    const segundosFormateados = segundos.toString().padStart(2, '0');

    return `${minutosFormateados}:${segundosFormateados}`;
});

function iniciarPartida() {
    if (intervaloCronometro !== null) {
        return;
    }

    iniciarCronometro();
    mostrarInstrucciones.value = false;
    tableroSurvivor.value?.iniciarPartida();
}

function iniciarCronometro() {
    inicioPartida = performance.now();
    intervaloCronometro = setInterval(() => {
        milisegundosTranscurridos.value = Math.floor(performance.now() - inicioPartida);
        const segundosActuales = Math.floor(milisegundosTranscurridos.value / 1000);

        if (segundosActuales !== segundosTranscurridos.value) {
            segundosTranscurridos.value = segundosActuales;
        }
    }, 10);
}

function terminarPartida(milisegundos) {
    if (intervaloCronometro !== null) {
        clearInterval(intervaloCronometro);
        intervaloCronometro = null;
    }

    milisegundosTranscurridos.value = milisegundos;
    segundosTranscurridos.value = Math.floor(milisegundos / 1000);
    tiempoFinal.value = milisegundos;
}

function volverAJugar() {
    tiempoFinal.value = null;
    milisegundosTranscurridos.value = 0;
    segundosTranscurridos.value = 0;
    tableroSurvivor.value?.reiniciarPartida();
    iniciarCronometro();
}

const tiempoFinalFormateado = computed(() => {
    if (tiempoFinal.value === null) {
        return '';
    }

    const minutos = Math.floor(tiempoFinal.value / 60000);
    const segundos = Math.floor(tiempoFinal.value / 1000) % 60;
    const milisegundos = tiempoFinal.value % 1000;

    return `${minutos.toString().padStart(2, '0')}:${segundos.toString().padStart(2, '0')}.${milisegundos.toString().padStart(3, '0')}`;
});

onUnmounted(() => {
    if (intervaloCronometro !== null) {
        clearInterval(intervaloCronometro);
    }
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
                    <li>Los contornos muestran las zonas de colisión en tiempo real.</li>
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
    width: min(100%, 480px);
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