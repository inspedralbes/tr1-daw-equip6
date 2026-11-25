<script setup>
import { ref } from 'vue';

const emit = defineEmits(['confirmar']);

const nom = ref('');
const color = ref('#10b981');

function confirmar() {
  const nomNet = nom.value.trim();
  if (!nomNet) return; // no deja entrar sin nombre

  emit('confirmar', { nom: nomNet, color: color.value });
}

</script>

<template>
  <div class="pantalla">
    <form class="content" @submit.prevent="confirmar">
      <input
        type="text"
        v-model="nom"
        placeholder="Introduce tu nombre"
        maxlength="20"
      >

      <input type="color" v-model="color">

      <button type="submit" :disabled="!nom.trim()">
        Confirmar
      </button>
    </form>
  </div>
</template>

<style scoped>
.pantalla {
  min-height: 100vh;
  display: flex;
  justify-content: center;
  align-items: center;
}

.content {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 15px;
  width: 280px;
  padding: 30px;
  background-color: #f4f4f4;
  border-radius: 15px;
  box-shadow: 0 4px 12px rgba(0, 0, 0, 0.15);
}

input[type="text"] {
  width: 100%;
  padding: 12px;
  border: 1px solid #ccc;
  border-radius: 8px;
  box-sizing: border-box;
  font-size: 15px;
  outline: none;
}

input[type="text"]:focus {
  border-color: #42b883;
}

input[type="color"] {
  width: 100%;
  height: 40px;
  border: none;
  cursor: pointer;
  border-radius: 8px;
}

button {
  width: 100%;
  padding: 12px;
  background-color: #42b883;
  color: white;
  border: none;
  border-radius: 8px;
  font-size: 15px;
  font-weight: bold;
  cursor: pointer;
  transition: background 0.2s;
}

button:hover:not(:disabled) {
  background-color: #369b6f;
}

button:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
</style>