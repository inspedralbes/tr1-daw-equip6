import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export const useRoomStore = defineStore('room', () => {

  // ===== STATE: los datos base =====

  // Todos los usuarios conectados: [{ id, nom, color, zona }]
  const jugadors = ref([]);

  // Las zonas del mapa: [{ nom, aforament }]
  const zones = ref([]);

  // Nombre de la zona donde estoy yo (null = estoy en el pasillo)
  const zonaActual = ref(null);


  // ===== GETTERS: valores que se calculan solos =====

  // Cuántos jugadores hay en total
  const totalJugadors = computed(() => jugadors.value.length);

  // Cada zona con sus ocupantes y si está llena
  const zonesAmbOcupacio = computed(() =>
    zones.value.map((z) => {
      // Jugadores cuya zona coincide con esta
      const ocupants = jugadors.value.filter((j) => j.zona === z.nom);
      // Llena si tiene límite (> 0) y ya se ha alcanzado
      const plena = z.aforament > 0 && ocupants.length >= z.aforament;
      return { ...z, ocupants, plena };
    })
  );

  // Jugadores que no están en ninguna zona
  const jugadorsAlPassadis = computed(() =>
    jugadors.value.filter((j) => !j.zona)
  );

  // Datos de la zona donde estoy yo (null si estoy en el pasillo)
  const infoZonaActual = computed(() =>
    zonesAmbOcupacio.value.find((z) => z.nom === zonaActual.value) || null
  );


  // ===== ACTIONS: las formas de cambiar los datos =====

  // Sustituye la lista entera (al entrar, el servidor manda a todos)
  function setJugadors(llista) {
    jugadors.value = llista;
  }

  // Añade un jugador nuevo, sin duplicarlo si ya estaba
  function afegirJugador(jugador) {
    const jaExisteix = jugadors.value.some((j) => j.id === jugador.id);
    if (!jaExisteix) jugadors.value.push(jugador);
  }

  // Quita un jugador por su id (cuando se desconecta)
  function eliminarJugador(id) {
    jugadors.value = jugadors.value.filter((j) => j.id !== id);
  }

  // Cambia la zona de un jugador
  function canviarZonaJugador(id, zona) {
    const jugador = jugadors.value.find((j) => j.id === id);
    if (jugador) jugador.zona = zona;
  }

  // Guarda las zonas del mapa (ignora el spawn y otros objetos)
  function setZones(elementsMapa) {
    zones.value = elementsMapa
      .filter((e) => e.tipus === 'Zona')
      .map((e) => ({ nom: e.nom, aforament: e.aforament ?? 0 })); // sin aforo = 0 = sin límite
  }

  // Guarda en qué zona estoy (solo el nombre)
  function setZonaActual(zona) {
    zonaActual.value = zona ? zona.nom : null;
  }

  function reset() {
    jugadors.value = [];
    zones.value = [];
    zonaActual.value = null;
  }

  return {
    jugadors, zones, zonaActual,
    totalJugadors, zonesAmbOcupacio, jugadorsAlPassadis, infoZonaActual,
    setJugadors, afegirJugador, eliminarJugador, canviarZonaJugador,
    setZones, setZonaActual, reset,
  };
});