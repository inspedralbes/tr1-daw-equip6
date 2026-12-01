<script setup>
import { ref } from 'vue';

const emit = defineEmits(['salir']);
const mostrarInstrucciones = ref(true);
</script>

<template>
    <main class="survivor">
        <header class="barra-superior">
            <h1>Survivor</h1>
            <div class="cronometro" aria-label="Cronómetro pendiente">--:--</div>
            <button type="button" class="boton-secundario" @click="emit('salir')">
                Salir
            </button>
        </header>

        <section class="tablero" aria-label="Tablero de Survivor">
            <p>El tablero de seis carriles se añadirá en el siguiente paso.</p>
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
                <p>Esquiva los obstáculos cambiando de carril y sobrevive todo lo que puedas.</p>
                <ul>
                    <li>El tablero tendrá seis carriles.</li>
                    <li>Usa las flechas izquierda y derecha para cambiar de carril.</li>
                    <li>La partida terminará cuando choques con un obstáculo.</li>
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
                        @click="mostrarInstrucciones = false"
                    >
                        Jugar
                    </button>
                </div>
            </section>
        </div>
    </main>
</template>

<style scoped>
.survivor {
    min-height: 100vh;
    padding: 24px;
    color: var(--text);
}

.barra-superior {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    max-width: 1000px;
    margin: 0 auto 24px;
}

.barra-superior h1 {
    margin: 0;
    color: var(--accent);
    font-size: 1.4rem;
}

.cronometro {
    font-family: 'Orbitron', sans-serif;
    font-size: 1.4rem;
    color: var(--text);
}

.tablero {
    display: grid;
    min-height: min(68vh, 560px);
    max-width: 1000px;
    margin: 0 auto;
    place-items: center;
    border: 1px solid var(--border);
    border-radius: 12px;
    background: var(--surface);
    text-align: center;
    color: var(--text-dim);
}

.fondo-modal {
    position: fixed;
    inset: 0;
    display: grid;
    place-items: center;
    padding: 20px;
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
    .survivor {
        padding: 16px;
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