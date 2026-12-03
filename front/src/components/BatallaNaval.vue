<script setup>
    import { ref, onUnmounted } from 'vue';
    import { socket } from '../services/socket.js'

    const emit = defineEmits(['volver']);
    const props = defineProps(['idPartida']);

    const casillasSeleccionadas = ref([]);
    const mensajeBarco = ref('');
    const partidaPreparada = ref(false);
    const barcosColocados = ref(0);
    const barcos = ref([]);
    const barcosTocados = ref([]);
    const barcosHundidos = ref(0);
    const disparos = ref([]);
    const impactos = ref([]);
    const fallos = ref([]); 
    const disparosRecibidos = ref([]);
    const partidaTerminada = ref(false);
    const miTurno = ref(true);
    const idPartida = ref('');
    const invitacionRecibida = ref(null);
    const heGanado = ref(false);

    function escucharPartidaCreada(data) {
        idPartida.value = data.id;
        console.log('Partida creada:', data);
    }
    function recibirInvitacion(data) {
        invitacionRecibida.value = data;
        console.log('Invitación recibida:', data);
    }
    function escucharPartidaIniciada(data) {
        idPartida.value = data.idPartida;
        invitacionRecibida.value = null;

        console.log('La partida ha comenzado:', data);
    }
    
    function aceptarInvitacion() {
        socket.emit('juego:aceptar', {
            idPartida: invitacionRecibida.value.idPartida
        });
    }
    function rechazarInvitacion() {
        invitacionRecibida.value = null;
    }
    
    function crearPartida() {
        socket.emit('juego:crear', {
            tipo: 'batalla-naval'
        })
    }

    socket.on('juego:iniciado', escucharPartidaIniciada);
    socket.on('juego:invitacion', recibirInvitacion);
    socket.on('juego:creado', escucharPartidaCreada);
    socket.on('juego:preparado', (data) => {

        partidaPreparada.value = true;
        miTurno.value = data.miTurno;

        if (miTurno.value) {
            mensajeBarco.value = '¡Los dos jugadores están preparados! Empiezas tú.';
        } else {
            mensajeBarco.value = '¡Los dos jugadores están preparados! Empieza el rival.';
        }
    });

    socket.on('juego:turno', (data) => {
        miTurno.value = data.miTurno;
    });

    socket.on('juego:resultado-disparo', (data) => {
        if (data.acertado) {
            impactos.value.push(data.casilla);
            mensajeBarco.value = '¡Tocado! Has acertado en un barco enemigo.';
        } else {
            fallos.value.push(data.casilla);
            mensajeBarco.value = '¡Agua! No has acertado.';
        }
    });

    socket.on('juego:recibir-disparo', (data) => {
        disparosRecibidos.value.push(data.casilla);

        if (data.acertado) {
            mensajeBarco.value = '¡El rival ha acertado en uno de tus barcos!';
        } else {
            mensajeBarco.value = 'El rival ha disparado al agua.';
        }
    });

    socket.on('juego:barco-hundido', (data) => {
        if (data.idJugador === socket.id) {
            barcosHundidos.value++;
            mensajeBarco.value = '¡Has hundido un barco enemigo!';
        } else {
            mensajeBarco.value = '¡El rival ha hundido uno de tus barcos!';
        }
    });

    socket.on('juego:finalizada', (data) => {
        partidaTerminada.value = true;
        heGanado.value = data.ganador === socket.id;

        if (data.ganador === socket.id) {
            mensajeBarco.value = '¡Enhorabuena! Has ganado la partida.';
        } else {
            mensajeBarco.value = '¡Has perdido! El rival ha hundido todos tus barcos.';
        }
    });

    onUnmounted(() => {
        socket.off('juego:creado', escucharPartidaCreada);
        socket.off('juego:invitacion', recibirInvitacion);
        socket.off('juego:iniciado', escucharPartidaIniciada);
        socket.off('juego:preparado');
        socket.off('juego:turno');
        socket.off('juego:resultado-disparo');
        socket.off('juego:recibir-disparo');
        socket.off('juego:finalizada');
    });

    function seleccionarCasilla(numero) {
        if (barcosColocados.value >= 3) {
            mensajeBarco.value = 'Ya has colocado los tres barcos.';
            return;
        }
        if (casillaOcupada(numero)) {
            mensajeBarco.value = 'Esa casilla ya está ocupada.';
            return;
        }

        if (casillasSeleccionadas.value.includes(numero)) {
            return;
        }

        if (casillasSeleccionadas.value.length >= 3) {
            return;
        }


        casillasSeleccionadas.value.push(numero);

        if (casillasSeleccionadas.value.length === 3) {
            if (comprobarBarco()) {
                barcosColocados.value++;
                barcos.value.push([...casillasSeleccionadas.value]);

                mensajeBarco.value = '¡Barco colocado correctamente!';

                casillasSeleccionadas.value = [];

                // Cuando estén colocados los tres barcos
                if (barcosColocados.value === 3) {
                    socket.emit('juego:barcos', {
                        idPartida: props.idPartida,
                        barcos: barcos.value
                    });

                    mensajeBarco.value = '¡Flota preparada! Esperando al rival.';
                }
            }
        }
    }

    function comprobarBarco() {
        if (casillasSeleccionadas.value.length !== 3) {
            return false;
        }

        const casillas = casillasSeleccionadas.value.sort((a, b) => a - b);

        // Comprobar horizontal
        if (
            Math.floor((casillas[0] - 1) / 10) === Math.floor((casillas[1] - 1) / 10) &&
            Math.floor((casillas[1] - 1) / 10) === Math.floor((casillas[2] - 1) / 10) &&
            casillas[1] === casillas[0] + 1 &&
            casillas[2] === casillas[1] + 1
        ) {
            return true;
        }

        // Comprobar vertical
        if (
            casillas[1] === casillas[0] + 10 &&
            casillas[2] === casillas[1] + 10
        ) {
            return true;
        }

        return false;
    }

    function disparar(numero) {
        if (partidaTerminada.value) {
            mensajeBarco.value = 'La partida ha terminado.';
            return;
        }
        if (barcosColocados.value < 3) {
            mensajeBarco.value = 'Primero tienes que colocar los tres barcos.';
            return;
        }
        if (!miTurno.value) {
            mensajeBarco.value = 'No es tu turno. Espera al rival.';
            return;
        }

        if (disparos.value.includes(numero)) {
            return;
        }

        // Enviar el disparo al servidor
        socket.emit('juego:disparar', {
            idPartida: props.idPartida,
            casilla: numero
        });

        disparos.value.push(numero);
        miTurno.value = false;
        return;

        // Comprobar si hemos acertado
        if (esBarco(numero)) {
            impactos.value.push(numero);
            barcosTocados.value.push(numero);
            mensajeBarco.value = '¡Tocado! Has acertado en un barco.';

            const barco = barcos.value.find(b => b.includes(numero));

            if (barco && comprobarBarcoHundido(barco)) {
                barcosHundidos.value++;
                mensajeBarco.value = '¡Barco hundido!';

                if (barcosHundidos.value === 3) {
                    partidaTerminada.value = true;
                    mensajeBarco.value = '¡Has ganado la partida!';
                }
            }

        } else {
            fallos.value.push(numero);
            mensajeBarco.value = '¡Agua! No has acertado.';
        }
    }

    function simularTurnoRival() {
        miTurno.value = true;
        mensajeBarco.value = 'El rival ha terminado. ¡Vuelve a ser tu turno!';
    }

    function casillaOcupada(numero) {
        for (let barco of barcos.value) {
            if (barco.includes(numero)) {
                return true;
            }
        }

        return false;
    }

    function esBarco(numero) {
        return casillaOcupada(numero);
    }
    function comprobarBarcoHundido(barco) {
        return barco.every(casilla =>
            barcosTocados.value.includes(casilla)
        );
    }
</script>

<template>     

<main class="batalla">

    <div v-if="invitacionRecibida" class="invitacion">
        <h3>¡Has recibido una invitación!</h3>

        <p>{{ invitacionRecibida.nom }} te invita a jugar.</p>
        <div class="botones-invitacion">
            <button @click="aceptarInvitacion">
                Aceptar
            </button>

            <button @click="rechazarInvitacion">
                Rechazar
            </button>
        </div>
    </div>

    <!-- CABECERA -->
    <header class="cabecera">
        <div class="icono">⚓</div>

        <div>
            <h1>BATALLA NAVAL</h1>
            <p>Prepara tu flota y conquista el océano</p>

            <button class="boton-volver" @click="emit('volver')">
                ← Volver al mapa
            </button>
        </div>

        <div class="estado-partida">
            <span class="punto"></span>
            {{ miTurno ? 'TU TURNO' : 'TURNO DEL RIVAL' }}
        </div>
    </header>

    <!-- INFORMACIÓN -->
    <section class="informacion">
        <div>
            <span class="etiqueta">JUGADOR 1</span>
            <h2>Tu flota</h2>
            <p>Prepara tus barcos para la batalla</p>
        </div>

        <div class="versus">VS</div>

        <div class="enemigo">
            <span class="etiqueta">JUGADOR 2</span>
            <h2>Flota enemiga</h2>
            <p>Esperando al oponente...</p>
        </div>
    </section>

    <!-- TABLEROS -->
    <section class="tableros">

        <div class="panel-tablero">
            <h3>🚢 TU TABLERO</h3>

            <div class="tablero">
                <div
                    v-for="numero in 100"
                    :key="numero"
                    class="casilla"
                    :class="{ 
                        seleccionada: casillasSeleccionadas.includes(numero), 
                        barco: esBarco(numero)
                    }"
                    @click="seleccionarCasilla(numero)"
                ></div>
            </div>

            <p class="descripcion">Aquí colocarás tus barcos</p>
        </div>

        <div class="panel-tablero">
            <h3>🎯 TABLERO ENEMIGO</h3>

            <div class="tablero">
                <div
                    v-for="numero in 100"
                    :key="numero"
                    class="casilla"
                    :class="{ 
                        impacto: impactos.includes(numero),
                        fallo: fallos.includes(numero)                        
                    }"
                    @click="disparar(numero)"
                ></div>
            </div>

            <p class="descripcion">Aquí lanzarás tus bombas</p>
        </div>

    </section>

    <!-- PARTE INFERIOR -->
    <section class="parte-inferior">

        <div class="flota">
            <h3>⚓ TU FLOTA</h3>
            <p>Barcos colocados: {{ barcosColocados }} / 3</p>

            <button @click="crearPartida">
                Crear partida de prueba
            </button>
            <p v-if="idPartida">
                ID de la partida: {{ idPartida }}
            </p>
            <p v-if="barcosColocados === 3">
                ¡Tu flota está preparada para combatir!
            </p>
            <button v-if="barcosColocados === 3">
                ⚔️ Esperando al rival...
            </button>

            <div class="barco">
                <span>🚢</span>
                <div>
                    <strong>Barco 1</strong>
                    <small>3 casillas</small>
                </div>
            </div>

            <div class="barco">
                <span>🚢</span>
                <div>
                    <strong>Barco 2</strong>
                    <small>3 casillas</small>
                </div>
            </div>

            <div class="barco">
                <span>🚢</span>
                <div>
                    <strong>Barco 3</strong>
                    <small>3 casillas</small>
                </div>
            </div>
            <button v-if="!miTurno" @click="simularTurnoRival">
                🔄 Simular turno del rival
            </button>
        </div>

        <div class="panel-mensaje">
            <div class="mensaje-icono">⚔️</div>
            <h3 v-if="partidaTerminada" :class="{ derrota: !heGanado }">
                {{ heGanado ? '🏆 ¡Has ganado la partida!' : '😢 ¡Has perdido la partida!' }}
            </h3>

            <h3 v-else>
                {{ miTurno ? '¡Tu turno de combate!' : '¡Espera al rival!' }}
            </h3>

            <p v-if="mensajeBarco">
                {{ mensajeBarco }}
            </p>

            <p v-else>
                Cuando ambos jugadores estén preparados, comenzará la batalla.
            </p>
        </div>

    </section>

</main>

</template>

<style scoped>
.batalla {
    min-height: 100vh;
    padding: 25px;
    background: #071629;
    color: #e2e8f0;
    font-family: Arial, sans-serif;
}

/* CABECERA */
.cabecera {
    display: flex;
    align-items: center;
    gap: 15px;
    padding: 20px;
    background: #102a43;
    border: 1px solid #1e4968;
    border-radius: 15px;
}

.icono {
    font-size: 40px;
}

.cabecera h1 {
    margin: 0;
    color: #38bdf8;
    letter-spacing: 2px;
}

.cabecera p {
    margin: 5px 0 0;
    color: #94a3b8;
}

.estado-partida {
    margin-left: auto;
    font-size: 12px;
    color: #fbbf24;
}

.punto {
    display: inline-block;
    width: 9px;
    height: 9px;
    margin-right: 5px;
    border-radius: 50%;
    background: #fbbf24;
}

/* INFORMACIÓN */
.informacion {
    display: flex;
    align-items: center;
    justify-content: space-around;
    margin: 30px 0;
    text-align: center;
}

.etiqueta {
    color: #38bdf8;
    font-size: 11px;
    letter-spacing: 2px;
}

.informacion h2 {
    margin: 8px 0;
}

.informacion p {
    color: #94a3b8;
    font-size: 13px;
}

.versus {
    padding: 12px;
    border-radius: 50%;
    background: #1e4968;
    color: #38bdf8;
    font-weight: bold;
}

.enemigo .etiqueta {
    color: #fb7185;
}

/* TABLEROS */
.tableros {
    display: flex;
    justify-content: center;
    gap: 40px;
    flex-wrap: wrap;
}

.panel-tablero {
    padding: 20px;
    background: #102a43;
    border: 1px solid #1e4968;
    border-radius: 15px;
}

.panel-tablero h3 {
    margin: 0 0 18px;
    color: #7dd3fc;
    text-align: center;
}

.tablero {
    display: grid;
    grid-template-columns: repeat(10, 32px);
    gap: 3px;
}

.casilla {
    width: 32px;
    height: 32px;
    box-sizing: border-box;
    background: #164e73;
    border: 1px solid #28709a;
    border-radius: 4px;
}

.descripcion {
    margin: 15px 0 0;
    color: #94a3b8;
    font-size: 12px;
    text-align: center;
}

/* PARTE INFERIOR */
.parte-inferior {
    display: flex;
    justify-content: center;
    gap: 40px;
    flex-wrap: wrap;
    margin-top: 30px;
}

.flota,
.panel-mensaje {
    padding: 20px;
    background: #102a43;
    border: 1px solid #1e4968;
    border-radius: 15px;
}

.flota h3 {
    margin-top: 0;
    color: #7dd3fc;
}

.barco {
    display: flex;
    align-items: center;
    gap: 12px;
}

.barco span {
    font-size: 25px;
}

.barco strong,
.barco small {
    display: block;
}

.barco small {
    margin-top: 4px;
    color: #94a3b8;
}

.panel-mensaje {
    max-width: 350px;
    text-align: center;
}

.mensaje-icono {
    font-size: 35px;
}

.panel-mensaje h3 {
    color: #38bdf8;
}

.panel-mensaje p {
    color: #94a3b8;
    font-size: 13px;
    line-height: 1.6;
}

.boton-volver {
    background: #0c2b45;
    color: #00e5ff;
    border: 1px solid #00e5ff;
    padding: 10px 18px;
    border-radius: 8px;
    cursor: pointer;
    font-size: 14px;
    margin-top: 10px;
    transition: 0.2s;
}

.boton-volver:hover {
    background: #00e5ff;
    color: #0c2b45;
}

.casilla.seleccionada {
    background: #00e5ff;
    border-color: #ffffff;
    box-shadow: 0 0 10px #00e5ff;
}
.casilla.barco {
    background: #fbbf24;
    border-color: #fde68a;
}
.casilla.disparada {
    background: #ef4444;
    border-color: #fca5a5;
}
.casilla.impacto {
    background: #ef4444;
    border-color: #fca5a5;
}

.casilla.fallo {
    background: #64748b;
    border-color: #94a3b8;
}
.derrota {
    color: #ef4444 !important;
}
/* MÓVILES */
@media (max-width: 600px) {
    .batalla {
        padding: 12px;
    }

    .cabecera {
        flex-wrap: wrap;
    }

    .estado-partida {
        margin-left: 0;
    }

    .tableros {
        gap: 20px;
    }

    .tablero {
        grid-template-columns: repeat(10, 26px);
    }

    .casilla {
        width: 26px;
        height: 26px;
    }
}
</style>