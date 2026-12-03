<script setup>
import { ref, watch, nextTick } from 'vue';
import { useChatStore } from '../stores/chat';

// Mi id, para distinguir mis mensajes de los demás
defineProps({
  meuId: { type: String, default: '' }
});

const emit = defineEmits(['enviar']);

const chat = useChatStore();
const text = ref('');
const llista = ref(null); // referencia al <ul> para hacer scroll

function enviar() {
  const net = text.value.trim();
  if (!net) return;

  emit('enviar', net);
  text.value = '';
}

// Cuando llega un mensaje, baja hasta el último
watch(() => chat.missatges.length, async () => {
  await nextTick(); // espera a que Vue pinte el mensaje nuevo
  if (llista.value) llista.value.scrollTop = llista.value.scrollHeight;
});

// "14:05" a partir del timestamp
function formatHora(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <div class="chat">
    <h3>Xat general</h3>

    <ul ref="llista" class="missatges">
      <li
        v-for="(m, i) in chat.missatges"
        :key="i"
        :class="{ meu: m.id === meuId }"
      >
        <span class="autor" :style="{ color: m.color }">{{ m.nom }}</span>
        <span class="hora">{{ formatHora(m.hora) }}</span>
        <p>{{ m.text }}</p>
      </li>
    </ul>

    <p v-if="chat.missatges.length === 0" class="buit">Encara no hi ha missatges</p>

    <!-- .stop evita que las teclas lleguen a Phaser (WASD) mientras escribes -->
    <form @submit.prevent="enviar">
      <input
        v-model="text"
        type="text"
        placeholder="Escriu un missatge..."
        maxlength="300"
        @keydown.stop
        @keyup.stop
      >
    </form>
  </div>
</template>

<style scoped>
.chat {
  margin-top: 20px;
}

.chat h3 {
  margin: 0 0 12px;
  font-size: 0.9rem;
  color: var(--accent);
}

.missatges {
  height: 180px;
  margin: 0 0 10px;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.missatges li {
  margin-bottom: 8px;
  padding-bottom: 6px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.missatges li.meu {
  text-align: right;
}

.autor {
  font-weight: bold;
}

.hora {
  margin-left: 6px;
  font-size: 11px;
  color: var(--text-dim);
}

.missatges p {
  margin: 2px 0 0;
  word-break: break-word;
}

.buit {
  color: var(--text-dim);
  font-size: 13px;
}

input {
  width: 100%;
  padding: 10px;
  background: transparent;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  font-family: inherit;
  font-size: 14px;
  outline: none;
}

input::placeholder {
  color: var(--text-dim);
}

input:focus {
  border-color: var(--accent);
}
</style>