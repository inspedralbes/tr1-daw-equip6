import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

export const useUserStore = defineStore('user', () => {
  const nom = ref('');
  const color = ref('#00e5ff');

  // GETTER: un valor calculado a partir del state
  const haEntrat = computed(() => nom.value !== '');

  function setUsuari(dades) {
    nom.value = dades.nom;
    color.value = dades.color;
  }

  function reset() {
    nom.value = '';
    color.value = '#00e5ff';
  }

  return { nom, color, haEntrat, setUsuari, reset };
});