require('dotenv').config();

const http = require('http');
const { Server } = require('socket.io');
const { createCallSignaling } = require('./callSignaling');

const server = http.createServer();
const allowedOrigins = [
    'http://localhost:5173',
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
const turnUrls = (process.env.TURN_URLS || '')
    .split(',')
    .map((url) => url.trim())
    .filter(Boolean);
const callSignaling = createCallSignaling(io, usuaris, {
    turnUrls,
    turnSecret: process.env.TURN_SHARED_SECRET || '',
    credentialTtlSeconds: Number(process.env.TURN_CREDENTIAL_TTL_SECONDS || 3600)
});

io.on('connection', (socket) => {
    callSignaling.register(socket);

    console.log('Cliente conectado:', socket.id);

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
            x: null,
            y: null,
            zona: null,
            direccion: 'avall',
            moviendo: false
        });

        // Avisar a los demás usuarios
        socket.broadcast.emit('usuario:entrar', {
            id: socket.id,
            nom: nom,
            color: color,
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
                    x: usuario.x,
                    y: usuario.y,
                    direccion: usuario.direccion,
                    moviendo: usuario.moviendo,
                    zona: usuario.zona   
                });
            }
        }

        socket.emit('jugadores:actuals', {
            jugadores: jugadores
        });

    });

    // Recibir y compartir la posición del jugador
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

    // Recibir y compartir la zona del jugador
    socket.on('jugador:zona', (data) => {
        let usuario = usuaris.get(socket.id);

        if (usuario) {
            usuario.zona = data.zona;

            socket.broadcast.emit('jugador:zona', {
                id: socket.id,
                zona: data.zona
            });
        }
    });
    
    // Recibir un mensaje de chat y reenviarlo a todos
    socket.on('chat:enviar', (data) => {
        let usuario = usuaris.get(socket.id);
        if (!usuario) return;

        let text = String(data.text || '').trim().slice(0, 300); // máximo 300 caracteres
        if (text === '') return;

        io.emit('chat:mensaje', {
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

        socket.broadcast.emit('usuario:salir', {
            id: socket.id
        });

        callSignaling.disconnect(socket.id);
        usuaris.delete(socket.id);
    });

});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor Socket.IO escuchando en el puerto ${PORT}`);
});
