<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import Phaser from 'phaser';
import { MapScene } from '../game/MapScene';

// Eventos que enviamos a App.vue
const emit = defineEmits(['mapa-carregat', 'canvi-zona']);

const contenidor = ref(null);
let game = null;

onMounted(() => {
    game = new Phaser.Game({
        type: Phaser.AUTO,
        width: 640,
        height: 480,
        backgroundColor: '#0f172a',
        pixelArt: true,

        physics: {
            default: 'arcade',
            arcade: {
                gravity: { y: 0 }
            }
        },

        parent: contenidor.value,
        scene: [MapScene]
    });

    // Recibir los objetos detectados desde MapScene
    game.events.on('mapa-carregat', (elements) => {
        emit('mapa-carregat', elements);
    });

    // Recibir la zona actual desde MapScene
    game.events.on('canvi-zona', (zona) => {
        emit('canvi-zona', zona);
    });
});

onUnmounted(() => {
    game?.destroy(true);
});
</script>

<template>
    <div ref="contenidor"></div>
</template>