
<script setup>
import { ref, computed, onMounted, onUnmounted } from 'vue';
import { socket } from '../services/socket.js';

const emit = defineEmits(['confirmar']);
const props = defineProps({
  mensaje: { type: String, default: '' }
});

const nom = ref('');
const color = ref('#00e5ff');

const modo = ref('unirse');
const roomsDisponibles = ref([]);
const roomSeleccionada = ref('');
const nuevaRoom = ref('');

const roomFinal = computed(() => {
  if (modo.value === 'crear') {
    return nuevaRoom.value.trim();
  }
  return roomSeleccionada.value.trim();
});

const puedeConfirmar = computed(() => {
  return Boolean(nom.value.trim()) && Boolean(roomFinal.value);
});

// Recibir y procesar las salas del servidor
function actualizarListaRooms(lista) {
  console.log('Rooms recibidas:', lista);

  if (!Array.isArray(lista)) {
    roomsDisponibles.value = [];
    return;
  }

  roomsDisponibles.value = lista
    .map((room) => {
      // Comprobar que sea un objeto
      if (!room || typeof room !== 'object') return null;

      return {
        nombre: typeof room.nombre === 'string'
          ? room.nombre.trim()
          : '',
        cantidad: Number(room.cantidad) || 0
      };
    })
    .filter(room => room.nombre !== '');

  // Seleccionar la primera sala si no hay ninguna seleccionada
  if (!roomsDisponibles.value.some(
    room => room.nombre === roomSeleccionada.value
  )) {
    roomSeleccionada.value =
      roomsDisponibles.value[0]?.nombre || '';
  }

  console.log('Rooms procesadas:', roomsDisponibles.value);
}

function pedirRooms() {
  socket.emit('rooms:listar');
}

function cambiarModo(nuevoModo) {
  modo.value = nuevoModo;

  if (nuevoModo === 'unirse') {
    pedirRooms();
  }
}

function confirmar() {
  const nomNet = nom.value.trim();
  const roomNet = roomFinal.value;

  if (!nomNet || !roomNet) return;

  emit('confirmar', {
    nom: nomNet,
    color: color.value,
    room: roomNet
  });
}

onMounted(() => {
  socket.on('rooms:lista', actualizarListaRooms);

  if (socket.connected) {
    pedirRooms();
  } else {
    socket.once('connect', pedirRooms);
  }
});

onUnmounted(() => {
  socket.off('rooms:lista', actualizarListaRooms);
});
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

      <div class="selector-modo" role="tablist">
        <button
          type="button"
          class="modo-btn"
          :class="{ activo: modo === 'unirse' }"
          @click="cambiarModo('unirse')"
        >
          Unirse a sala
        </button>

        <button
          type="button"
          class="modo-btn"
          :class="{ activo: modo === 'crear' }"
          @click="cambiarModo('crear')"
        >
          Crear sala
        </button>
      </div>

      <!-- Unirse a una room existente -->
      <div v-if="modo === 'unirse'" class="bloque-rooms">
        <div class="cabecera-rooms">
          <span>Salas disponibles</span>

          <button
            type="button"
            class="btn-refrescar"
            @click="pedirRooms"
          >
            Actualizar
          </button>
        </div>

        <div v-if="roomsDisponibles.length > 0" class="lista-rooms">
          <button
            v-for="room in roomsDisponibles"
            :key="room.nombre"
            type="button"
            class="room-item"
            :class="{ seleccionada: roomSeleccionada === room.nombre }"
            @click="roomSeleccionada = room.nombre"
          >
            <span class="room-nombre">{{ room.nombre }}</span>

            <span class="room-cantidad">
              {{ room.cantidad }}
              {{ room.cantidad === 1 ? 'persona' : 'personas' }}
            </span>
          </button>
        </div>

        <p v-else class="sin-rooms">
          No hay salas activas ahora mismo. Crea una nueva.
        </p>
      </div>

      <!-- Crear una room nueva -->
      <div v-else class="bloque-rooms">
        <input
          type="text"
          v-model="nuevaRoom"
          placeholder="Nombre de la sala (ej. mapa:2)"
          maxlength="40"
        >
      </div>

      <p v-if="props.mensaje" class="mensaje-error" role="alert">
        {{ props.mensaje }}
      </p>

      <button
        type="submit"
        class="btn-confirmar"
        :disabled="!puedeConfirmar"
      >
        {{ modo === 'crear' ? 'Crear y entrar' : 'Unirse y entrar' }}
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
  width: 320px;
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
  box-sizing: border-box;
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

.selector-modo {
  display: flex;
  gap: 8px;
  width: 100%;
}

.modo-btn {
  flex: 1;
  padding: 10px;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 13px;
  font-weight: bold;
  cursor: pointer;
}

.modo-btn.activo {
  background: var(--accent);
  color: var(--bg);
  border-color: var(--accent);
}

.bloque-rooms {
  width: 100%;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.cabecera-rooms {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
  color: var(--text-dim);
}

.btn-refrescar {
  width: auto;
  padding: 4px 8px;
  font-size: 12px;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 6px;
  cursor: pointer;
}

.lista-rooms {
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 160px;
  overflow-y: auto;
}

.room-item {
  display: flex;
  justify-content: space-between;
  align-items: center;
  width: 100%;
  padding: 10px 12px;
  background: transparent;
  color: var(--text);
  border: 1px solid var(--border);
  border-radius: 8px;
  font-size: 14px;
  cursor: pointer;
}

.room-item.seleccionada {
  border-color: var(--accent);
  background: rgba(0, 229, 255, 0.12);
}

.room-nombre {
  font-weight: 600;
}

.room-cantidad {
  font-size: 12px;
  color: var(--text-dim);
}

.sin-rooms {
  margin: 4px 0;
  font-size: 13px;
  color: var(--text-dim);
  text-align: center;
}

.btn-confirmar {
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

.mensaje-error {
  align-self: stretch;
  margin: 0;
  color: #fca5a5;
  font-size: 0.9rem;
  text-align: center;
}

button:disabled {
  opacity: 0.4;
  cursor: not-allowed;
}
</style>
