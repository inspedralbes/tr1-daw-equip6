<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import {socket} from './services/socket.js';
import './assets/theme.css';

// Datos del usuario
const nom = ref('');
const color = ref('#10b981');

// Control de pantallas
const mostrarMenu = ref(true);
const mensaje = ref('');

// Datos del mapa
const elementsMapa = ref([]);

// Conectar al servidor
onMounted(() => {
    socket.connect();

    socket.on('UserResposta', (respuesta) => {

        if (respuesta.correcte) {
            mostrarMenu.value = false;
            mensaje.value = '';
        } else {
            mensaje.value = respuesta.missatge;
        }

    });
});

// Enviar usuario al servidor
function entrar(dades) {

    nom.value = dades.nom;
    color.value = dades.color;

    mensaje.value = '';

    socket.emit('User', {
        nom: nom.value,
        color: color.value
    });
}

// Limpiar listener
onUnmounted(() => {
    socket.off('UserResposta');
});
</script>

<template>

  <!-- PANTALLA 1: LOGIN -->
  <LoginView v-if="mostrarMenu" @confirmar="entrar" />

  <!-- PANTALLA 2: MAPA -->
  <main v-else class="mapa">

    <div class="contenido">

      <!-- Mapa de Phaser -->
      <section class="juego">

        <h2>Bienvenido, {{ nom }}</h2>

        <PhaserCanvas
          @mapa-carregat="elementsMapa = $event"
        />

      </section>


      <!-- Panel de objetos -->
      <aside class="panel">

        <h3>Objetos del Mapa (Tiled)</h3>

        <p v-if="elementsMapa.length === 0">
          Cargando objetos...
        </p>

        <ul>

          <li
            v-for="(el, i) in elementsMapa"
            :key="i"
          >

            <strong>[{{ el.tipus }}]</strong>
            {{ el.nom }}

            <span v-if="el.tipus === 'Zona' && el.aforament !== undefined">
              (Máx. {{ el.aforament }} pers.)
            </span>

          </li>

        </ul>

      </aside>

    </div>

  </main>

</template>

<style scoped>
.mapa {
  min-height: 100vh;
  padding: 24px;
}

.contenido {
  display: flex;
  gap: 24px;
  align-items: flex-start;
  justify-content: center;
  flex-wrap: wrap;
}

.juego {
  flex: 1;
  min-width: 300px;
}

.juego h2 {
  margin: 0 0 14px;
  font-size: 1.1rem;
  color: var(--text-dim);
}

.nombre {
  color: var(--accent);
  text-shadow: var(--glow);
}

.marco {
  display: inline-block;
  padding: 6px;
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--glow);
}

.panel {
  min-width: 260px;
  padding: 18px;
  background: var(--surface);
  backdrop-filter: blur(10px);
  border: 1px solid var(--border);
  border-radius: 12px;
  box-shadow: var(--glow);
}

.panel h3 {
  margin: 0 0 12px;
  font-size: 0.9rem;
  color: var(--accent);
}

.panel ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

.panel li {
  margin-bottom: 8px;
  padding-bottom: 8px;
  border-bottom: 1px solid rgba(255, 255, 255, 0.06);
}

.panel strong {
  color: var(--accent-2);
}

.cargando {
  color: var(--text-dim);
  animation: pulso 1.4s ease-in-out infinite;
}

@keyframes pulso {
  50% { opacity: 0.4; }
}
</style>