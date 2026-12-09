<script setup>
import { ref, watch, nextTick, onMounted } from 'vue';
import { useChatStore } from '../stores/chat';

const props = defineProps({
  meuId: { type: String, default: '' }
});
const emit = defineEmits(['enviar']);

const chat = useChatStore();
const text = ref('');
const llista = ref(null);
const seguirFinal = ref(true);

function enviar() {
  const missatge = text.value.trim();
  if (!missatge) return;

  seguirFinal.value = true;
  emit('enviar', missatge);
  text.value = '';
}

function actualitzarScroll(event) {
  const element = event.currentTarget;
  seguirFinal.value = element.scrollHeight - element.scrollTop - element.clientHeight < 40;
}

watch(() => chat.missatges.at(-1), async () => {
  await nextTick();
  if (seguirFinal.value && llista.value) {
    llista.value.scrollTop = llista.value.scrollHeight;
  }
});

onMounted(() => {
  if (llista.value) llista.value.scrollTop = llista.value.scrollHeight;
});

function formatHora(ms) {
  return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}
</script>

<template>
  <div class="chat">
    <h3>Xat general</h3>

    <ul
      ref="llista"
      class="missatges"
      role="log"
      aria-label="Mensajes del chat"
      @scroll="actualitzarScroll"
    >
      <li
        v-for="(m, i) in chat.missatges"
        :key="`${m.id}-${m.hora}-${i}`"
        :class="{ meu: m.id === props.meuId }"
      >
        <span class="autor" :style="{ color: m.color }">{{ m.nom }}</span>
        <time class="hora">{{ formatHora(m.hora) }}</time>
        <p>{{ m.text }}</p>
      </li>
    </ul>

    <p v-if="chat.missatges.length === 0" class="buit">Encara no hi ha missatges</p>

    <form class="composer" @submit.prevent="enviar">
      <input
        v-model="text"
        type="text"
        placeholder="Escriu un missatge..."
        aria-label="Escribe un mensaje"
        maxlength="300"
        @keydown.stop
        @keyup.stop
      >
      <button type="submit" :disabled="!text.trim()">Enviar</button>
    </form>
    <p class="contador">{{ text.length }}/300</p>
  </div>
</template>

<style scoped>
.chat {
  margin-top: 20px;
}

.chat h3 {
  margin: 0 0 12px;
  color: var(--accent);
  font-size: 0.9rem;
}

.missatges {
  display: flex;
  flex-direction: column;
  gap: 8px;
  height: 180px;
  margin: 0 0 10px;
  padding: 0;
  overflow-y: auto;
  list-style: none;
}

.missatges li {
  align-self: flex-start;
  max-width: 90%;
  padding: 7px 10px;
  border-radius: 10px 10px 10px 2px;
  background: rgba(139, 92, 246, 0.12);
  overflow-wrap: anywhere;
}

.missatges li.meu {
  align-self: flex-end;
  border-radius: 10px 10px 2px 10px;
  background: rgba(0, 229, 255, 0.1);
}

.autor {
  font-weight: bold;
}

.hora {
  margin-left: 6px;
  color: var(--text-dim);
  font-size: 11px;
}

.missatges p {
  margin: 3px 0 0;
}

.buit,
.contador {
  color: var(--text-dim);
  font-size: 12px;
}

.composer {
  display: flex;
  gap: 8px;
}

.composer input {
  min-width: 0;
  flex: 1;
  padding: 9px;
  border: 1px solid var(--border);
  border-radius: 8px;
  color: var(--text);
  background: transparent;
  font: inherit;
}

.composer button {
  padding: 0 12px;
  border: 0;
  border-radius: 8px;
  color: var(--bg);
  background: var(--accent);
  font: inherit;
  font-weight: 600;
}

.composer button:disabled {
  opacity: 0.5;
}

.contador {
  margin: 4px 0 0;
  text-align: right;
}
</style>
