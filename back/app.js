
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

const port = 3000;

io.on('connection', (socket) => {

    console.log('Cliente conectado:', socket.id);

    if (socket.recovered) {
        console.log('Estado de la conexión recuperado correctamente');
    } else {
        console.log('Sesión nueva o estado no recuperado');
    }

    socket.on('disconnect', (reason) => {
        console.log('Cliente desconectado:', socket.id);
        console.log('Motivo:', reason);
    });

});

server.listen(port, () => {
    console.log(`Servidor Socket.IO escuchando en el puerto ${port}`);
});
