<script setup>
import { ref } from 'vue';

const emit = defineEmits(['confirmar']);

const nom = ref('');
const color = ref('#00e5ff');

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
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 15px;
}

input[type="text"] {
  width: 100%;
  padding: 12px;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  font-size: 15px;
  outline: none;
}

input[type="text"]::placeholder {
  color: var(--text-dim);
}

input[type="text"]:focus {
  border-color: var(--accent);
}

input[type="color"] {
  width: 100%;
  height: 40px;
  padding: 0;
  background: none;
  border: 1px solid var(--border);
  border-radius: 8px;
  cursor: pointer;
}

button {
  width: 100%;
  padding: 12px;
  background: var(--accent);
  color: var(--bg);
  border: none;
  border-radius: 8px;
  font-size: 15px;
  font-weight: bold;
  cursor: pointer;
}

button:hover:not(:disabled) {
  opacity: 0.85;
}

button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>