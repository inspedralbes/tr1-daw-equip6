
const http = require('http');
const { Server } = require('socket.io');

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
            color: color
        });

        socket.emit('UserResposta', {
            correcte: true,
            missatge: 'Nombre aceptado'
        });

        console.log('Usuario registrado:', nom, color);
    });
    socket.on('disconnect', (reason) => {
        console.log('Cliente desconectado:', socket.id);
        console.log('Motivo:', reason);
    });

});

server.listen(PORT, "0.0.0.0", () => {
    console.log(`Servidor Socket.IO escuchando en el puerto ${PORT}`);
});
