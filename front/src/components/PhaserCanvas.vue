<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import Phaser from 'phaser';
import { MapScene } from '../game/MapScene';
const emit = defineEmits([
    'mapa-carregat',
    'canvi-zona',
    'posicio-jugador',
    'solicitar-videollamada',
    'solicitar-ranking-jugador'
]);

const props = defineProps({
    nom: String,
    color: String,
    posicionInicial: {
        type: Object,
        default: () => ({ x: null, y: null })
    }
})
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
        scene: [new MapScene({
            nom: props.nom,
            color: props.color,
            x: props.posicionInicial.x,
            y: props.posicionInicial.y
        })]
    });

    // Recibir los objetos detectados desde MapScene
    game.events.on('mapa-carregat', (elements) => {
        emit('mapa-carregat', elements);
    });

    // Recibir la zona actual desde MapScene
    game.events.on('canvi-zona', (zona) => {
        emit('canvi-zona', zona);
    });

    game.events.on('posicio-jugador', (posicion) => {
        emit('posicio-jugador', posicion);
    });

    game.events.on('solicitar-videollamada', (datos) => {
        emit('solicitar-videollamada', datos);
    });

    game.events.on('solicitar-ranking-jugador', (datos) => {
        emit('solicitar-ranking-jugador', datos);
    });
});

onUnmounted(() => {
    game?.events.off('posicio-jugador');
    game?.destroy(true);
});
</script>

<template>
    <div ref="contenidor"></div>
</template>