<script setup>
import { onMounted, onUnmounted, ref } from 'vue';
import Phaser from 'phaser';
import { SurvivorScene } from '../game/SurvivorScene.js';

const contenedor = ref(null);
let juego = null;

function iniciarPartida() {
    juego?.events.emit('survivor:start');
}

defineExpose({ iniciarPartida });

onMounted(() => {
    juego = new Phaser.Game({
        type: Phaser.AUTO,
        backgroundColor: '#05060f',
        parent: contenedor.value,
        scale: {
            mode: Phaser.Scale.RESIZE,
            width: 640,
            height: 480
        },
        scene: [SurvivorScene]
    });
});

onUnmounted(() => {
    juego?.destroy(true);
    juego = null;
});
</script>

<template>
    <div
        ref="contenedor"
        class="contenedor-tablero"
        role="img"
        aria-label="Tablero de Survivor con seis carriles y el jugador en el tercer carril"
    />
</template>

<style scoped>
.contenedor-tablero {
    width: 100%;
    height: 100%;
}

.contenedor-tablero :deep(canvas) {
    display: block;
    width: 100%;
    height: 100%;
}
</style>
