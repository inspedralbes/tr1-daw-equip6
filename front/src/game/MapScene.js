import Phaser from 'phaser';
import { socket } from '../services/socket.js';

export class MapScene extends Phaser.Scene {

    constructor(datosUsuario) {
        super('MapScene');

        this.nomUsuario = datosUsuario.nom;
        this.colorUsuario = datosUsuario.color;
        this.posicionInicial = {
            x: datosUsuario.x,
            y: datosUsuario.y
        };
    }

    preload() {

        // Cargar el tileset
        this.load.image(
            'tiles_plaza',
            'assets/tilesets/tileset.png'
        );

        // Cargar el mapa de Tiled
        this.load.tilemapTiledJSON(
            'mapa_plaza',
            'assets/maps/mapa.json'
        );

        // Cargar el sprite de George
        this.load.spritesheet(
            'george',
            '/assets/sprites/george.png',
            {
                frameWidth: 48,
                frameHeight: 48
            }
        );
    }

    create() {

        // Crear el mapa
        const map = this.make.tilemap({
            key: 'mapa_plaza'
        });

        // Cámara y límites del mundo
        this.physics.world.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        this.cameras.main.setBounds(0, 0, map.widthInPixels, map.heightInPixels);
        this.cameras.main.setRoundPixels(true); // evita líneas entre tiles al hacer scroll

        // Guardar las zonas del mapa
        this.zones = [];

        // Conectar el tileset con la imagen
        const tileset = map.addTilesetImage(
            'tileset_tiled',
            'tiles_plaza'
        );

        if (!tileset) {
            console.error('Error: revisa el nombre tileset_tiled');
            return;
        }

        // Crear las capas del mapa
        const capaTerra = map.createLayer(
            'terra',
            tileset,
            0,
            0
        );

        const capaParets = map.createLayer(
            'parets',
            tileset,
            0,
            0
        );

        // Colisiones de las paredes
        capaParets?.setCollisionByProperty({
            collides: true
        });

        // Obtener la capa de objetos
        const capaObjectes = map.getObjectLayer('Objectes');

        // Lista de elementos detectados
        const elementsDetectats = [];

        // Recorrer los objetos de Tiled
        capaObjectes?.objects.forEach((obj) => {

            // Leer las propiedades personalizadas
            const propietats = this.obtenirPropietats(obj);

            // Calcular el centro del objeto
            const cx = obj.x + (obj.width || 0) / 2;
            const cy = obj.y + (obj.height || 0) / 2;

            // SPAWN: crear a George
            if (propietats.tipus === 'spawn') {

                this.avatar = this.physics.add.sprite(
                    cx,
                    cy,
                    'george',
                    0
                );

                this.avatar.setTint(
                    Phaser.Display.Color.HexStringToColor(this.colorUsuario).color
                );

                if (
                    Number.isFinite(this.posicionInicial.x) &&
                    Number.isFinite(this.posicionInicial.y)
                ) {
                    this.avatar.setPosition(
                        this.posicionInicial.x,
                        this.posicionInicial.y
                    );
                }

                this.avatar.body.setSize(16, 12);

                this.avatar.body.setOffset(16, 32);

                this.avatar.setCollideWorldBounds(true);

                // Colisión con las paredes
                this.physics.add.collider(
                    this.avatar,
                    capaParets
                );
            }

            // ZONA: detectar salas
            if (propietats.tipus === 'zona') {

                // Crear el rectángulo de la zona
                const rect = new Phaser.Geom.Rectangle(
                    obj.x,
                    obj.y,
                    obj.width,
                    obj.height
                );

                // Guardar la zona
                this.zones.push({
                    nom: propietats.nomJoc || propietats.nomSala || obj.name || 'Sala',
                    nomJoc: propietats.nomJoc || null,
                    rect
                });

                // Dibujar la zona
                this.add.rectangle(
                    cx,
                    cy,
                    obj.width,
                    obj.height,
                    0x10b981,
                    0.18
                ).setStrokeStyle(
                    1.5,
                    0x10b981
                );

                // Nombre de la sala
                this.add.text(
                    cx,
                    obj.y + 12,
                    propietats.nomJoc || propietats.nomSala || 'Sala',                    {
                        fontSize: '11px',
                        color: '#a7f3d0'
                    }
                ).setOrigin(0.5);

                // Añadir la zona a la lista de Vue
                elementsDetectats.push({
                    tipus: 'Zona',
                    nom: propietats.nomJoc || propietats.nomSala || 'Sense nom',
                    aforament: propietats.aforament || 0
                });
            }

        });

        // Inicializar George después de recorrer los objetos
        if (this.avatar) {

            // Dirección inicial
            this.direccio = 'avall';

            // Frames de George cuando está quieto
            this.frameQuiets = {
                avall: 0,
                esquerra: 1,
                amunt: 2,
                dreta: 3
            };

            // Crear la etiqueta con su nombre
            this.etiqueta = this.add.text(
                this.avatar.x,
                this.avatar.y - 30,
                this.nomUsuario,
                {
                    fontSize: '13px',
                    fontFamily: 'sans-serif',
                    color: '#ffffff',
                    backgroundColor: '#0f172a88'
                }
            ).setOrigin(0.5);

            // Crear las animaciones
            this.crearAnimacions();

            // Controles de las flechas
            this.cursors = this.input.keyboard.createCursorKeys();

            // Controles WASD
            this.teclesWASD = this.input.keyboard.addKeys(
                'W,A,S,D'
            );

            // La cámara sigue a tu avatar
            this.cameras.main.startFollow(this.avatar, true, 0.1, 0.1);
            this.cameras.main.centerOn(this.avatar.x, this.avatar.y); // empieza ya centrada, sin deslizarse desde la esquina

        } else {
            console.error('No se ha encontrado el spawn de George');
        }

        // Zona actual de George
        this.zonaActual = null;

        this.jugadores = new Map();

        this.ultimoEnvio = 0;

                // Guardar los eventos de Socket.IO
        this.handleUsuarioEntrar = (jugador) => this.crearJugador(jugador);
        this.handleJugadorMover = (jugador) => this.actualizarJugador(jugador);
        this.handleUsuarioSalir = (datos) => this.eliminarJugador(datos.id);
        this.handleJugadorEstado = (datos) => this.actualizarEstado(datos);

        this.handleJugadoresActuales = (datos) => {
            datos.jugadores.forEach((jugador) => {
                this.crearJugador(jugador);
            });
        };

        // Escuchar los eventos
        socket.on('usuario:entrar', this.handleUsuarioEntrar);
        socket.on('jugador:mover', this.handleJugadorMover);
        socket.on('usuario:salir', this.handleUsuarioSalir);
        socket.on('jugador:estado', this.handleJugadorEstado);
        socket.on('jugadores:actuals', this.handleJugadoresActuales);

        // Limpiar eventos al cerrar la escena
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.limpiarListeners, this);
        this.events.once(Phaser.Scenes.Events.DESTROY, this.limpiarListeners, this);

        socket.emit('jugadores:solicitar');

        // Enviar los objetos detectados a Vue
        this.game.events.emit(
            'mapa-carregat',
            elementsDetectats
        );
    }

    limpiarListeners() {
        socket.off('usuario:entrar', this.handleUsuarioEntrar);
        socket.off('jugador:mover', this.handleJugadorMover);
        socket.off('usuario:salir', this.handleUsuarioSalir);
        socket.off('jugador:estado', this.handleJugadorEstado);
        socket.off('jugadores:actuals', this.handleJugadoresActuales);
    }

    crearJugador(jugador) {
        if (this.jugadores.has(jugador.id)) return;   // ya existe, no lo dupliques

        if (jugador.x === null || jugador.y === null) {
            return;
        }

        let personaje = this.add.sprite(
            jugador.x,
            jugador.y,
            'george',
            0
        )

        personaje.setTint(
            Phaser.Display.Color.HexStringToColor(jugador.color).color
        );

        let nombre = this.add.text(
            jugador.x,
            jugador.y - 30,
            jugador.nom,
            {
                fontSize: '13px',
                color: jugador.color,
                backgroundColor: '#0f172a88'
            }
        ).setOrigin(0.5);

        let estadoTexto = this.add.text(
            jugador.x,
            jugador.y + 25,
            '● Disponible',
            {
                fontSize: '10px',
                color: '#22c55e',
                backgroundColor: '#0f172a88'
            }
        ).setOrigin(0.5);

        this.jugadores.set(jugador.id, {
            personaje,
            nombre,
            estadoTexto,
            estado: jugador.estado || 'disponible'
        });

        this.actualizarEstado({
            id: jugador.id,
            estado: jugador.estado || 'disponible'
        });
    }

    actualizarEstado(datos) {
        let jugador = this.jugadores.get(datos.id);
        if (!jugador) return;

        jugador.estado = datos.estado;

        if (datos.estado === 'disponible') {
            jugador.estadoTexto.setText('● Disponible');
            jugador.estadoTexto.setColor('#22c55e');
        }
        if (datos.estado === 'jugando') {
            jugador.estadoTexto.setText('● Jugando');
            jugador.estadoTexto.setColor('#f97316');
        }
        if (datos.estado === 'videollamada') {
            jugador.estadoTexto.setText('● En videollamada');
            jugador.estadoTexto.setColor('#3b82f6');
        }
    }


    actualizarJugador(jugador) {
        let jugadorGuardado = this.jugadores.get(jugador.id);

        if (!jugadorGuardado) {
            this.crearJugador(jugador);
            return;
        }

        // Actualizar posición
        jugadorGuardado.personaje.setPosition(
            jugador.x,
            jugador.y
        );

        // Actualizar dirección
        let direccion = jugador.direccion || 'avall';

        jugadorGuardado.direccion = direccion;

        // Actualizar animación
        if (jugador.moviendo) {
            jugadorGuardado.personaje.anims.play(
                `caminar-${direccion}`,
                true
            );
        } else {
            jugadorGuardado.personaje.anims.stop();

            jugadorGuardado.personaje.setFrame(
                this.frameQuiets[direccion]
            );
        }

        // Actualizar posición del nombre
        jugadorGuardado.nombre.setPosition(
            jugador.x,
            jugador.y - 30
        );

        // Actualizar posición del estado
        jugadorGuardado.estadoTexto.setPosition(
            jugador.x,
            jugador.y + 25
        );
    }   

    eliminarJugador(id) {
        let jugador = this.jugadores.get(id);

        if (jugador) {
            jugador.personaje.destroy();
            jugador.nombre.destroy();
            jugador.estadoTexto.destroy();
            this.jugadores.delete(id);
        }
    }

    crearAnimacions() {

        const dirs = [

            {
                clau: 'caminar-avall',
                frames: [0, 4, 8, 12]
            },

            {
                clau: 'caminar-esquerra',
                frames: [1, 5, 9, 13]
            },

            {
                clau: 'caminar-amunt',
                frames: [2, 6, 10, 14]
            },

            {
                clau: 'caminar-dreta',
                frames: [3, 7, 11, 15]
            }

        ];

        dirs.forEach((d) => {

            this.anims.create({
                key: d.clau,

                frames: this.anims.generateFrameNumbers(
                    'george',
                    {
                        frames: d.frames
                    }
                ),

                frameRate: 8,
                repeat: -1
            });

        });
    }

    obtenirPropietats(obj) {

        const resultat = {};

        (obj.properties || []).forEach((p) => {
            resultat[p.name] = p.value;
        });

        return resultat;
    }

    comprovarZones() {

        // Posición de los pies de George
        const peuY = this.avatar.y + 14;

        // Buscar si George está dentro de alguna zona
        const trobada = this.zones.find((z) => {

            return Phaser.Geom.Rectangle.Contains(
                z.rect,
                this.avatar.x,
                peuY
            );

        }) || null;

        // Comprobar si ha cambiado de zona
        if (trobada?.nom !== this.zonaActual?.nom) {

            this.zonaActual = trobada;

            // Enviar la zona actual a Vue
            this.game.events.emit(
                'canvi-zona',
                trobada ? {
                    nom: trobada.nom,
                    nomJoc: trobada.nomJoc
                } : null
            );
        }
    }

    update() {

        // Si George no existe, no hacer nada
        if (!this.avatar) {
            return;
        }

        let vx = 0;
        let vy = 0;

        // Movimiento horizontal
        if (
            this.cursors.left.isDown ||
            this.teclesWASD.A.isDown
        ) {
            vx = -1;
        }

        if (
            this.cursors.right.isDown ||
            this.teclesWASD.D.isDown
        ) {
            vx = 1;
        }

        // Movimiento vertical
        if (
            this.cursors.up.isDown ||
            this.teclesWASD.W.isDown
        ) {
            vy = -1;
        }

        if (
            this.cursors.down.isDown ||
            this.teclesWASD.S.isDown
        ) {
            vy = 1;
        }

        // Calcular la velocidad
        const vel = new Phaser.Math.Vector2(
            vx,
            vy
        ).normalize().scale(160);

        this.avatar.setVelocity(
            vel.x,
            vel.y
        );

        // Si George se mueve
        if (vx !== 0 || vy !== 0) {

            // Determinar la dirección
            if (Math.abs(vx) > Math.abs(vy)) {
                this.direccio = vx < 0 ? 'esquerra' : 'dreta';
            } else {
                this.direccio = vy < 0 ? 'amunt' : 'avall';
            }

            // Reproducir animación
            this.avatar.anims.play(
                `caminar-${this.direccio}`,
                true
            );

        } else {

            // Si está quieto
            this.avatar.anims.stop();

            this.avatar.setFrame(
                this.frameQuiets[this.direccio]
            );
        }

        // Actualizar la posición del nombre
        this.etiqueta.setPosition(
            this.avatar.x,
            this.avatar.y - 30
        );

        // Comprobar si está dentro de una sala
        this.comprovarZones();

        let ahora = Date.now();

        if (ahora - this.ultimoEnvio >= 10) {

            socket.emit('jugador:mover', {
                x: this.avatar.x,
                y: this.avatar.y,
                direccion: this.direccio,
                moviendo: vx !== 0 || vy !== 0
            });

            this.game.events.emit('posicio-jugador', {
                x: this.avatar.x,
                y: this.avatar.y
            });

            this.ultimoEnvio = ahora;
        }
    }
}