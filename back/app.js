const http = require('http');
const { Server } = require('socket.io');
const { obtenirOCrearUsuari } = require('./db');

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

io.on('connection', (socket) => {

    console.log('Cliente conectado:', socket.id);

    if (socket.recovered) {
        console.log('Estado de la conexión recuperado correctamente');
    } else {
        console.log('Sesión nueva o estado no recuperado');
    }

    socket.on('User', async (data) => {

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

        // Guardar usuario en memoria
        usuaris.set(socket.id, {
            dbId: dbId,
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
