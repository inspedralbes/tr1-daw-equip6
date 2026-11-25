import Phaser from 'phaser';

export class MapScene extends Phaser.Scene {
    constructor() {
        super('MapScene');
    }

    preload() {
        this.load.image('tiles_plaza', 'assets/tilesets/tileset.png');
        this.load.tilemapTiledJSON('mapa_plaza', 'assets/maps/mapa.json');
        this.load.spritesheet('george', '/assets/sprites/george.png', {frameWidth:48, frameHeight:48});
    }

    create() {
        const map = this.make.tilemap({
            key: "mapa_plaza"
        });
        this.zones = [];
        // Conectar el tileset con la imagen
        const tileset = map.addTilesetImage('tileset_tiled', 'tiles_plaza');

        if(!tileset) {
            console.error('Error: revisa el nombre tileset_tiled');
            return;
        }

        // Crear las capas en el orden correcto
        const capaTerra = map.createLayer('terra', tileset, 0, 0);
        const capaParets = map.createLayer('parets', tileset, 0, 0);

        // Colision de las paredes

        capaParets?.setCollisionByProperty({ collides: true });


        // Leer los objetos del Tiled

        const capaObjectes = map.getObjectLayer('Objectes');

        const elementsDetectats = [];

        capaObjectes?.objects.forEach((obj) => {
            
            //Leer las propiedades personalizadas
            const propietats = this.obtenirPropietats(obj);

            // Calcular el centro del obj
            const cx = obj.x + (obj.width || 0) / 2;
            const cy = obj.y + (obj.height || 0) / 2;

            // SPAWN

            if(propietats.tipus === 'spawn') {
                this.avatar = this.physics.add.sprite(cx, cy, 'george', 0);
                this.avatar.body.setSize(16, 12);
                this.avatar.body.setOffset(16,32);
                this.avatar.setCollideWorldBounds(true); // Evita salir del mapa

                this.physics.world.createDebugGraphic();

                this.physics.add.collider(this.avatar, capaParets);

            }

            this.direccio = 'avall'
            this.frameQuiets = { avall: 0, esquerra: 1, amunt: 2, dreta: 3};
            this.etiqueta = this.add.text(this.avatar.x, this.avatar.y - 30,'George', {fontSize: '13px', fontFamily: 'sans-serif', color: '#ffffff', backgroundColor: '#0f172a88'}).setOrigin(0.5);
            this.crearAnimacions();
            this.cursors = this.input.keyboard.createCursorKeys();
            this.teclesWASD = this.input.keyboard.addKeys('W,A,S,D');


            // ZONA : Sala de Reunions

            if(propietats.tipus === 'zona') {
                const rect = new Phaser.Geom.Rectangle(
                    obj.x,
                    obj.y,
                    obj.width,
                    obj.height
                );
                this.zones.push({
                    nom: propietats.nomSala || 'Sala',
                    rect
                });
                this.add.rectangle(
                    cx,
                    cy, 
                    obj.width,
                    obj.height,
                    0x10b981,
                    0.18
                ).setStrokeStyle(1.5, 0x10b981);
                this.add.text(
                    cx,
                    obj.y + 12,
                    propietats.nomSala || 'Sala',
                    {fontSize: '11px', color: '#a7f3d0'}
                ).setOrigin(0.5);
                elementsDetectats.push({
                    tipus: 'Zona',
                    nom: propietats.nomSala || 'Sense nom',
                    aforament: propietats.aforament || 0
                });
            }

        });
        
        this.zonaActual = null; // Guarda la sala donde estamos para detectar cambios

        // Enviar los elementos detectados a Vue
        this.game.events.emit('mapa-carregat', elementsDetectats);
    }

    crearAnimacions() {
        const dirs = [
            { clau: 'caminar-avall',    frames: [0, 4, 8, 12] },  // Columna 0
            { clau: 'caminar-esquerra', frames: [1, 5, 9, 13] },  // Columna 1
            { clau: 'caminar-amunt',    frames: [2, 6, 10, 14] }, // Columna 2
            { clau: 'caminar-dreta',    frames: [3, 7, 11, 15] }  // Columna 3

        ];
        dirs.forEach((d) =>{
            this.anims.create({
                key: d.clau,
                frames: this.anims.generateFrameNumbers('george', {frames: d.frames}),
                frameRate: 8, repeat: -1
            })
        })
    }

    obtenirPropietats(obj) {
        const resultat = {};

        (obj.properties || []).forEach((p) => {
            resultat[p.name] = p.value;
        })

        return resultat;
    }
    
    comprovarZones() {
        const peuY = this.avatar.y + 14;
        const trobada = this.zones.find((z) => Phaser.Geom.Rectangle.Contains(z.rect, this.avatar.x, peuY)) || null;
        if(trobada?.nom !== this.zonaActual?.nom) {
            this.zonaActual = trobada;
            this.game.events.emit('canvi-zona', trobada ? {nom: trobada.nom} : null);
        }
    }

    update() {
        if(!this.avatar) return;
        let vx = 0, vy= 0;
        if (this.cursors.left.isDown || this.teclesWASD.A.isDown)  vx = -1;
        if (this.cursors.right.isDown || this.teclesWASD.D.isDown) vx =  1;
        if (this.cursors.up.isDown || this.teclesWASD.W.isDown)    vy = -1;
        if (this.cursors.down.isDown || this.teclesWASD.S.isDown)  vy =  1;


        const vel = new Phaser.Math.Vector2(vx, vy).normalize().scale(160);
        this.avatar.setVelocity(vel.x, vel.y);


        if (vx !== 0 || vy !== 0) {
            if(Math.abs(vx) > Math.abs(vy)) this.direccio = vx < 0 ? 'esquerra' : 'dreta';
            else this.direccio = vy < 0 ? 'amunt' : 'avall';
            this.avatar.anims.play(`caminar-${this.direccio}`, true);
        } else {
            this.avatar.anims.stop();
            this.avatar.setFrame(this.frameQuiets[this.direccio]);
        }
        this.etiqueta.setPosition(this.avatar.x, this.avatar.y -30);

        this.comprovarZones();
    }
}