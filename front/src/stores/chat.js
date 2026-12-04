import { defineStore } from 'pinia';
import { ref } from 'vue';

export const useChatStore = defineStore('chat', () => {
  // STATE: [{ id, nom, color, text, hora }]
  const missatges = ref([]);

  // ACTION: añade un mensaje y guarda solo los últimos 100
  function afegirMissatge(missatge) {
    missatges.value.push(missatge);
    if (missatges.value.length > 100) missatges.value.shift();
  }

  function reset() {
    missatges.value = [];
  }

  return { missatges, afegirMissatge, reset };
});