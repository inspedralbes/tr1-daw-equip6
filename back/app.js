require('dotenv').config();

const http = require('http');
const { Server } = require('socket.io');
const {
    obtenirOCrearUsuari,
    guardarMejorPuntuacion,
    registrarVictoria,
    obtenirClasificacion,
    obtenirClassificacions,
    obtenirClasificacionJugador
} = require('./db');
const { randomUUID } = require('crypto');
const { createCallSignaling } = require('./callSignaling');

const server = http.createServer();
const allowedOrigins = process.env.ALLOWED_ORIGINS 
    ? process.env.ALLOWED_ORIGINS.split(',').map(origin => origin.trim())
    : [
        'http://localhost:5173',
        'http://localhost:5174',
        'https://localhost:8443',
        'https://spacebar.daw.inspedralbes.cat:8443'
    ];

const io = new Server(server, {
    cors: {
        origin: allowedOrigins,
        methods: ['GET', 'POST']
    },
    connectionStateRecovery: {
        maxDisconnectionDuration: 2 * 60 * 1000,
        skipMiddlewares: false
    }
});

const PORT = process.env.PORT || 3000;
let usuaris = new Map();
let partidasJuegos = new Map();
let survivorInicios = new Map();
let rooms = [];
const turnUrls = (process.env.TURN_URLS || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
const callSignaling = createCallSignaling(io, usuaris, {
    turnUrls,
    turnSecret: process.env.TURN_SHARED_SECRET || '',
    credentialTtlSeconds: Number(process.env.TURN_CREDENTIAL_TTL_SECONDS || 3600)
});

function contarJugadoresEnRoom(nombreRoom) {
    let cantidad = 0;

    for (const usuario of usuaris.values()) {
        if (usuario.room === nombreRoom) {
            cantidad++;
        }
    }

    return cantidad;
}
io.on('connection', (socket) => {
    callSignaling.register(socket);

    console.log('Cliente conectado:', socket.id);

    socket.on('survivor:iniciar', () => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        survivorInicios.set(socket.id, Date.now());
    });

    socket.on('survivor:terminar', async () => {
        const usuario = usuaris.get(socket.id);
        const inicio = survivorInicios.get(socket.id);

        if (!usuario || inicio === undefined) {
            return;
        }

        survivorInicios.delete(socket.id);
        const puntuacion = Math.max(0, Date.now() - inicio);

        try {
            await guardarMejorPuntuacion(usuario.dbId, 'spaceship', puntuacion);
        } catch (error) {
            console.error('Error al guardar la puntuación de Survivor:', error);
            socket.emit('survivor:resultado', {
                correcte: false,
                missatge: 'No se pudo guardar la puntuación'
            });
            return;
        }

        try {
            const clasificacion = await obtenirClasificacion('spaceship');
            socket.emit('survivor:resultado', {
                correcte: true,
                puntuacion,
                clasificacion
            });
        } catch (error) {
            console.error('Error al cargar la clasificación de Survivor:', error);
            socket.emit('survivor:resultado', {
                correcte: true,
                puntuacion,
                clasificacion: [],
                missatgeClasificacion: 'No se pudo cargar la clasificación'
            });
        }
    });

    socket.on('clasificaciones:solicitar', async () => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        try {
            const clasificaciones = await obtenirClassificacions();
            socket.emit('clasificaciones:resultado', {
                correcte: true,
                clasificaciones
            });
        } catch (error) {
            console.error('Error al cargar las clasificaciones:', error);
            socket.emit('clasificaciones:resultado', {
                correcte: false,
                missatge: 'No se pudieron cargar las clasificaciones'
            });
        }
    });
    
    socket.on('jugador:clasificaciones:solicitar', async (data) => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        try {
            const clasificaciones = await obtenirClasificacionJugador(data.nom);

            socket.emit('jugador:clasificaciones:resultado', {
                correcte: true,
                nom: data.nom,
                clasificaciones
            });
        } catch (error) {
            console.error('Error al cargar las clasificaciones del jugador:', error);

            socket.emit('jugador:clasificaciones:resultado', {
                correcte: false,
                missatge: 'No se pudieron cargar las clasificaciones del jugador'
            });
        }
    });

    socket.on('juego:crear', (data) => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        let tipoJuego = data.tipo;
        let idPartida = randomUUID();

        partidasJuegos.set(idPartida, {
            id: idPartida,
            room: usuaris.get(socket.id).room,
            tipo: tipoJuego,
            jugadores: [socket.id]
        });

        socket.emit('juego:creado', {
            id: idPartida,
            tipo: tipoJuego
        });
    })
    socket.on('juego:invitar', (data) => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        let partida = partidasJuegos.get(data.idPartida);

        if (!partida) {
            return;
        }

        if (!partida.jugadores.includes(socket.id)) {
            return;
        }

        let jugadorInvitado = usuaris.get(data.idJugador);
        let jugador = usuaris.get(socket.id);

        if (!jugadorInvitado || !jugador) {
            return;
        }

        if (jugadorInvitado.room !== jugador.room) {
            return;
        }


        if (data.idJugador === socket.id) {
            return;
        }

        partida.jugadorInvitado = data.idJugador;


        io.to(data.idJugador).emit('juego:invitacion', {
            idPartida: partida.id,
            tipo: partida.tipo,
            idJugador: socket.id,
            nom: jugador.nom
        });
    })

    // Aceptar una invitación
    socket.on('juego:aceptar', (data) => {

        let usuario = usuaris.get(socket.id);

        if (!usuario) {
            return;
        }

        let partida = partidasJuegos.get(data.idPartida);

        if (!partida) {
            return;
        }
        if (partida.room && usuario.room !== partida.room) {
            return;
        }

        if (partida.jugadorInvitado !== socket.id) {
            return;
        }
        if (partida.jugadores.length >= 2) {
            return;
        }

        partida.jugadores.push(socket.id);

        partida.jugadorInvitado = null;

        io.to(partida.jugadores[0]).emit('juego:iniciado', {
            idPartida: partida.id,
            tipo: partida.tipo,
            idOponente: partida.jugadores[1]
        });

        socket.emit('juego:iniciado', {
            idPartida: partida.id,
            tipo: partida.tipo,
            idOponente: partida.jugadores[0]
        });
    });

    // Recibir los barcos de un jugador
    socket.on('juego:barcos', (data) => {

        let partida = partidasJuegos.get(data.idPartida);

        if (!partida) {
            return;
        }

        if (!partida.jugadores.includes(socket.id)) {
            return;
        }

        // Guardar los barcos del jugador
        if (!partida.barcos) {
            partida.barcos = {};
        }

        partida.barcos[socket.id] = data.barcos;

        // Comprobar si los dos jugadores están preparados
        if (Object.keys(partida.barcos).length === 2) {

            // El primer jugador empieza
            partida.turno = partida.jugadores[0];

            io.to(partida.jugadores[0]).emit('juego:preparado', {
                miTurno: true
            });

            io.to(partida.jugadores[1]).emit('juego:preparado', {
                miTurno: false
            });
        }
    });

    // Recibir un disparo de un jugador
    socket.on('juego:disparar', async (data) => {
        let partida = partidasJuegos.get(data.idPartida);

        if (!partida) return;
        if (partida.terminada) return;
        // Comprobar que sea el turno del jugador
        if (partida.turno !== socket.id) return;

        // Buscar al rival
        let rival = partida.jugadores.find(id => id !== socket.id);

        //evitar error si aún no hay rival o si falta colocar barcos
        if (!rival) return;
        if (!partida.barcos || !partida.barcos[rival]) return;

        // Guardar los disparos realizados
        if (!partida.disparos) {
            partida.disparos = {};
        }

        if (!partida.disparos[socket.id]) {
            partida.disparos[socket.id] = [];
        }

        // Evitar disparar dos veces a la misma casilla
        if (partida.disparos[socket.id].includes(data.casilla)) return;

        partida.disparos[socket.id].push(data.casilla);

        // Comprobar si hemos acertado
        let barcosRival = partida.barcos[rival];

        let acertado = barcosRival.some(barco =>
            barco.includes(data.casilla)
        );

        // Comprobar si algún barco ha sido hundido
        if (!partida.barcosHundidos) {
            partida.barcosHundidos = {};
        }

        if (!partida.barcosHundidos[socket.id]) {
            partida.barcosHundidos[socket.id] = [];
        }

        let indiceHundido = barcosRival.findIndex((barco, indice) => {
            return barco.every(casilla =>
                partida.disparos[socket.id].includes(casilla)
            ) && !partida.barcosHundidos[socket.id].includes(indice);
        });

        // Si hemos hundido un barco
        if (indiceHundido !== -1) {
            let barcoHundido = barcosRival[indiceHundido];

            partida.barcosHundidos[socket.id].push(indiceHundido);

            socket.emit('juego:barco-hundido', {
                casillas: barcoHundido,
                idJugador: socket.id
            });

            io.to(rival).emit('juego:barco-hundido', {
                casillas: barcoHundido,
                idJugador: socket.id
            });

            // Comprobar si el jugador ha hundido los tres barcos
            if (partida.barcosHundidos[socket.id].length === 3) {
                partida.terminada = true;
                let victoriaGuardada = false;

                try {
                    await registrarVictoria(usuaris.get(socket.id).dbId, 'battleship');
                    victoriaGuardada = true;
                } catch (error) {
                    console.error('Error al guardar la victoria de Batalla Naval:', error);
                }

                const resultado = {
                    ganador: socket.id,
                    victoriaGuardada
                };

                socket.emit('juego:finalizada', resultado);
                io.to(rival).emit('juego:finalizada', resultado);
            }
        }


        // Enviar el resultado al jugador que ha disparado
        socket.emit('juego:resultado-disparo', {
            casilla: data.casilla,
            acertado: acertado
        });

        // Avisar al rival de que ha recibido un disparo
        io.to(rival).emit('juego:recibir-disparo', {
            casilla: data.casilla,
            acertado: acertado
        });

        // Cambiar el turno
        partida.turno = rival;

        io.to(socket.id).emit('juego:turno', {
            miTurno: false
        });

        io.to(rival).emit('juego:turno', {
            miTurno: true
        });

    });

    if (socket.recovered) {
        console.log('Estado de la conexión recuperado correctamente');
    } else {
        console.log('Sesión nueva o estado no recuperado');
    }

    socket.on('User', async (data) => {
        let roomElegida = String(data.room || 'mapa:1').trim();
        if (!roomElegida) roomElegida = 'mapa:1';


        let nom = data.nom.trim();
        let color = data.color;

        // Comprobar que no esté vacío
        if (nom === '') {
            socket.emit('UserResposta', {
                correcte: false,
                missatge: 'El nombre no puede estar vacío'
            });
            return;
        }

        // La tabla admite 40 caracteres y un color tipo #00e5ff
        if (nom.length > 40 || !/^#[0-9a-fA-F]{6}$/.test(color)) {
            socket.emit('UserResposta', {
                correcte: false,
                missatge: 'Datos no válidos'
            });
            return;
        }

        // Comprobar si el nombre ya está ocupado (conectado ahora mismo)
        let ocupat = false;

        for (let usuari of usuaris.values()) {
            if (usuari.nom.toLowerCase() === nom.toLowerCase()) {
                ocupat = true;
                break;
            }
        }

        if (ocupat) {
            socket.emit('UserResposta', {
                correcte: false,
                missatge: 'Este nombre ya está ocupado'
            });
            return;
        }

        // buscar o crear el usuario en la base de datos
        let dbId;
        try {
            dbId = await obtenirOCrearUsuari(nom, color);
        } catch (error) {
            console.error('Error de base de datos:', error);
            socket.emit('UserResposta', {
                correcte: false,
                missatge: 'Error del servidor, inténtalo de nuevo'
            });
            return;
        }


        if (!rooms.includes(roomElegida)) {
            rooms.push(roomElegida);
        }

        socket.join(roomElegida);

        // Guardar usuario en memoria
        usuaris.set(socket.id, {
            dbId: dbId,
            nom: nom,
            color: color,
            room: roomElegida,
            estado: 'disponible',
            x: null,
            y: null,
            zona: null,
            direccion: 'avall',
            moviendo: false
        });

        // Avisar a los demás usuarios
        socket.to(roomElegida).emit('usuario:entrar', {
            id: socket.id,
            nom: nom,
            color: color,
            estado: 'disponible',
            x: null,
            y: null,
            zona: null
        });

        socket.emit('UserResposta', {
            correcte: true,
            missatge: 'Nombre aceptado'
        });

        console.log('Usuario registrado:', nom, color, '(id BD:', dbId + ')');
    });

    // Enviar la lista de jugadores conectados
    socket.on('jugadores:solicitar', () => {
        const miUsuario = usuaris.get(socket.id);
        if (!miUsuario) return;

        const jugadores = [];

        for (const [id, usuario] of usuaris) {
            if (id !== socket.id && usuario.room === miUsuario.room) {
                jugadores.push({
                    id,
                    nom: usuario.nom,
                    color: usuario.color,
                    estado: usuario.estado,
                    x: usuario.x,
                    y: usuario.y,
                    direccion: usuario.direccion,
                    moviendo: usuario.moviendo,
                    zona: usuario.zona
                });
            }
        }

        socket.emit('jugadores:actuals', { jugadores });
    });

    socket.on('rooms:listar', () => {
       
        const lista = rooms.map((nombreRoom) => ({
            nombre: nombreRoom,
            cantidad: contarJugadoresEnRoom(nombreRoom)
        }));

        socket.emit('rooms:lista', lista);
    });


    // Recibir y compartir la posición del jugador
    socket.on('jugador:estado', (nuevoEstado) => {
        let usuario = usuaris.get(socket.id);
        if (!usuario || !usuario.room) return;

        usuario.estado = nuevoEstado;

        socket.to(usuario.room).emit('jugador:estado', {
            id: socket.id,
            estado: nuevoEstado
        });

    });


    socket.on('jugador:mover', (data) => {

        let usuario = usuaris.get(socket.id);
        if (!usuario || !usuario.room) return;

        usuario.x = data.x;
        usuario.y = data.y;
        usuario.direccion = data.direccion;
        usuario.moviendo = data.moviendo;

        socket.to(usuario.room).emit('jugador:mover', {
            id: socket.id,
            nom: usuario.nom,
            color: usuario.color,
            x: usuario.x,
            y: usuario.y,
            direccion: usuario.direccion,
            moviendo: usuario.moviendo
        });

    });

    // Recibir la zona y actualizar el estado del jugador
    socket.on('jugador:zona', (data) => {
        let usuario = usuaris.get(socket.id);
        if (!usuario || !usuario.room) return;


        usuario.zona = data.zona;

        let zona = String(data.zona || '').trim().toLowerCase();

        if (zona === 'sala de reunions' || zona === 'sala de reuniones') {
            usuario.estado = 'videollamada';
        } else if (zona === 'survivor' || zona === 'batalla naval') {
            usuario.estado = 'jugando';
        } else {
            usuario.estado = 'disponible';
        }

        socket.to(usuario.room).emit('jugador:zona', {
            id: socket.id,
            zona: data.zona,
            estado: usuario.estado
        });

    });

    // Recibir un mensaje de chat y reenviarlo a todos
    socket.on('chat:enviar', (data) => {
        let usuario = usuaris.get(socket.id);
        if (!usuario || !usuario.room) return;

        let text = String(data.text || '').trim().slice(0, 300); // máximo 300 caracteres
        if (text === '') return;

        io.to(usuario.room).emit('chat:mensaje', {
            id: socket.id,
            nom: usuario.nom,
            color: usuario.color,
            text: text,
            hora: Date.now()
        });
    });

    socket.on('disconnect', (reason) => {
        console.log('Cliente desconectado:', socket.id);
        console.log('Motivo:', reason);

        const usuario = usuaris.get(socket.id);
        const roomSalida = usuario?.room;

        if (roomSalida) {
            socket.to(roomSalida).emit('usuario:salir', {
                id: socket.id
            });
        }

        callSignaling.disconnect(socket.id);
        survivorInicios.delete(socket.id);
        usuaris.delete(socket.id);

        if (roomSalida && typeof rooms !== 'undefined' && Array.isArray(rooms)) {
            const quedaAlguien = Array.from(usuaris.values()).some(
                (u) => u.room === roomSalida
            );
            if (!quedaAlguien) {
                const idx = rooms.indexOf(roomSalida);
                if (idx !== -1) {
                    rooms.splice(idx, 1);
                }
            }
        }
    });
});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor Socket.IO escuchando en el puerto ${PORT}`);
});
