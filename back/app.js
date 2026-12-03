const http = require('http');
const { Server } = require('socket.io');
const { randomUUID } = require('crypto');

const server = http.createServer();

const io = new Server(server, {
    cors: {
        origin: 'http://localhost:5173',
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

// Gestión de partidas de los juegos

io.on('connection', (socket) => {
    socket.onAny((evento, ...datos) => {
        console.log('Evento recibido:', evento, datos);
    });

    console.log('Cliente conectado:', socket.id);

    socket.on('juego:crear', (data) => {
        if (!usuaris.has(socket.id)) {
            return;
        }

        let tipoJuego = data.tipo;
        let idPartida = randomUUID();    

        partidasJuegos.set(idPartida, {
            id: idPartida,
            tipo: tipoJuego,
            jugadores: [socket.id]
        });

        socket.emit('juego:creado', {
            id: idPartida,
            tipo: tipoJuego
        });
        console.log('Partida creada:', idPartida, 'Tipo:', tipoJuego);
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

        if (!jugadorInvitado) {
            return;
        }

        if (data.idJugador === socket.id) {
            return;
        }

        partida.jugadorInvitado = data.idJugador;

        let jugador = usuaris.get(socket.id);

        io.to(data.idJugador).emit('juego:invitacion', {
            idPartida: partida.id,
            tipo: partida.tipo,
            idJugador: socket.id,
            nom: jugador.nom
        });
        console.log('Invitación enviada a:', jugadorInvitado.nom);
        console.log('Invitacion recibida:', data)
    })

    // Aceptar una invitación
    socket.on('juego:aceptar', (data) => {

        console.log('Petición para aceptar partida:', data);
        console.log('ID del socket que acepta:', socket.id);
console.log('Partida encontrada:', partidasJuegos.has(data.idPartida));
        if (!usuaris.has(socket.id)) {
            return;
        }

        let partida = partidasJuegos.get(data.idPartida);

        if (!partida) {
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
            tipo: partida.tipo
        });

        socket.emit('juego:iniciado', {
            idPartida: partida.id,
            tipo: partida.tipo
        });
        console.log('Aceptación recibida:', data);  

    });

    if (socket.recovered) {
        console.log('Estado de la conexión recuperado correctamente');
    } else {
        console.log('Sesión nueva o estado no recuperado');
    }

    socket.on('User', (data) => {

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

        // Comprobar si el nombre ya está ocupado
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

        // Guardar usuario y color
        usuaris.set(socket.id, {
            nom: nom,
            color: color,
            estado: 'disponible',
            x: null,
            y: null,
            direccion: 'avall',
            moviendo: false
        });

        // Avisar a los demás usuarios
        socket.broadcast.emit('usuario:entrar', {
            id: socket.id,
            nom: nom,
            color: color,
            estado: 'disponible',
            x: null,
            y: null
        });

        socket.emit('UserResposta', {
            correcte: true,
            missatge: 'Nombre aceptado'
        });

        console.log('Usuario registrado:', nom, color);
    });

    // Enviar la lista de jugadores conectados
    socket.on('jugadores:solicitar', () => {

        let jugadores = [];

        for (let [id, usuario] of usuaris) {
            if (id !== socket.id) {
                jugadores.push({
                    id: id,
                    nom: usuario.nom,
                    color: usuario.color,
                    estado: usuario.estado,
                    x: usuario.x,
                    y: usuario.y,
                    direccion: usuario.direccion,
                    moviendo: usuario.moviendo
                });
            }
        }

        socket.emit('jugadores:actuals', {
            jugadores: jugadores
        });

    });

    // Recibir y compartir la posición del jugador
    socket.on('jugador:estado', (nuevoEstado) => {
        let usuario = usuaris.get(socket.id);
        if (usuario) {
            usuario.estado = nuevoEstado;

            socket.broadcast.emit('jugador:estado', {
                id: socket.id,
                estado: nuevoEstado
            });
            console.log(usuario.nom, 'ahora está:', nuevoEstado);
        }
    });


    socket.on('jugador:mover', (data) => {

        console.log('Movimiento recibido:', data);

        let usuario = usuaris.get(socket.id);

        if (usuario) {
            usuario.x = data.x;
            usuario.y = data.y;
            usuario.direccion = data.direccion;
            usuario.moviendo = data.moviendo;

            socket.broadcast.emit('jugador:mover', {
                id: socket.id,
                nom: usuario.nom,
                color: usuario.color,
                x: usuario.x,
                y: usuario.y,
                direccion: usuario.direccion,
                moviendo: usuario.moviendo
            });
        }

    });

    socket.on('disconnect', (reason) => {
        console.log('Cliente desconectado:', socket.id);
        console.log('Motivo:', reason);

        socket.broadcast.emit('usuario:salir', {
            id: socket.id
        });

        usuaris.delete(socket.id);
    });

});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor Socket.IO escuchando en el puerto ${PORT}`);
});
