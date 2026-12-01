<script setup>
const emit = defineEmits(['volver']);
</script>

<template>     <main class="batalla">

    <!-- CABECERA -->
    <header class="cabecera">
        <div class="icono">⚓</div>

        <div>
            <h1>BATALLA NAVAL</h1>
            <p>Prepara tu flota y conquista el océano</p>
        </div>

        <div class="estado-partida">
            <span class="punto"></span>
            PARTIDA EN ESPERA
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
                ></div>
            </div>

            <p class="descripcion">Aquí lanzarás tus bombas</p>
        </div>

    </section>

    <!-- PARTE INFERIOR -->
    <section class="parte-inferior">

        <div class="flota">
            <h3>⚓ TU FLOTA</h3>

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
        </div>

        <div class="panel-mensaje">
            <div class="mensaje-icono">⚔️</div>
            <h3>¡Prepárate para combatir!</h3>
            <p>Cuando ambos jugadores estén preparados, comenzará la batalla.</p>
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
    margin-top: 12px;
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