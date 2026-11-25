<script setup>
import { ref, onMounted, onUnmounted } from 'vue';
import LoginView from './components/LoginView.vue';
import PhaserCanvas from './components/PhaserCanvas.vue';
import {socket} from './services/socket.js';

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

button:hover {
  background-color: #369b6f;
}

/* Pantalla del mapa */

.mapa {
  min-height: 100vh;
  padding: 20px;
  font-family: sans-serif;
}

.contenido {
  display: flex;
  gap: 20px;
  align-items: flex-start;
  justify-content: center;
  flex-wrap: wrap;
}

.juego {
  flex: 1;
  min-width: 300px;
}

.panel {
  min-width: 260px;
  background-color: #1e293b;
  color: white;
  padding: 16px;
  border-radius: 10px;
}

.panel li {
  margin-bottom: 8px;
}

</style>
