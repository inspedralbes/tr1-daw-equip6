import Phaser from 'phaser';

const LANE_COUNT = 6;
const OBSTACLE_INTERVAL_MS = 1250;
const OBSTACLE_SPEED = 280;

export class SurvivorScene extends Phaser.Scene {
    constructor() {
        super('SurvivorScene');
    }

    create() {
        this.playerLane = 2;
        this.obstacles = [];
        this.partidaIniciada = false;
        this.partidaTerminada = false;
        this.scale.on(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        this.input.keyboard.on('keydown', this.handleKeyDown, this);
        this.game.events.on('survivor:start', this.startObstacleSpawner, this);
        this.game.events.on('survivor:restart', this.restartGame, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners, this);
        this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupListeners, this);

        this.drawBoard(this.scale.gameSize);
    }

    drawBoard({ width, height }) {
        this.children.removeAll(true);
        this.boardWidth = width;
        this.boardHeight = height;
        this.obstacles = [];
        const laneWidth = width / LANE_COUNT;

        for (let lane = 0; lane < LANE_COUNT; lane += 1) {
            const centerX = laneWidth * (lane + 0.5);
            const color = lane % 2 === 0 ? 0x0c1024 : 0x10162b;
            this.add.rectangle(centerX, height / 2, laneWidth, height, color);
        }

        const dividers = this.add.graphics();
        dividers.lineStyle(2, 0x34415f, 0.9);

        for (let lane = 1; lane < LANE_COUNT; lane += 1) {
            const x = lane * laneWidth;
            dividers.lineBetween(x, 0, x, height);
        }

        const playerX = laneWidth * (this.playerLane + 0.5);
        const playerY = height * 0.88;
        const avatarHeight = Math.min(height * 0.09, 48);
        const avatarHalfWidth = Math.min(laneWidth * 0.18, avatarHeight * 0.46);
        this.playerTop = playerY - avatarHeight * 0.6;
        this.playerBottom = playerY + avatarHeight * 0.4;

        this.playerHitbox = this.add.rectangle(
            playerX,
            (this.playerTop + this.playerBottom) / 2,
            avatarHalfWidth * 2,
            this.playerBottom - this.playerTop,
            0x00e5ff,
            0.08
        ).setStrokeStyle(2, 0x00e5ff);

        this.avatar = this.add.graphics({ x: playerX, y: playerY });
        this.avatar.fillStyle(0x00e5ff, 1);
        this.avatar.fillTriangle(
            0,
            -avatarHeight * 0.6,
            -avatarHalfWidth,
            avatarHeight * 0.4,
            avatarHalfWidth,
            avatarHeight * 0.4
        );
    }

    startObstacleSpawner() {
        if (this.partidaIniciada) {
            return;
        }

        this.partidaIniciada = true;
        this.inicioPartida = performance.now();
        this.spawnObstacle();
        this.obstacleSpawner = this.time.addEvent({
            delay: OBSTACLE_INTERVAL_MS,
            loop: true,
            callback: this.spawnObstacle,
            callbackScope: this
        });
    }

    restartGame() {
        if (this.obstacleSpawner) {
            this.time.removeEvent(this.obstacleSpawner);
        }

        this.obstacleSpawner = null;
        this.partidaIniciada = false;
        this.partidaTerminada = false;
        this.playerLane = 2;
        this.drawBoard(this.scale.gameSize);
        this.startObstacleSpawner();
    }

    spawnObstacle() {
        const lane = Phaser.Math.Between(0, LANE_COUNT - 1);
        const laneWidth = this.boardWidth / LANE_COUNT;
        const size = Math.min(laneWidth * 0.35, 44);
        const x = laneWidth * (lane + 0.5);
        const y = -size;
        const sprite = this.add.rectangle(
            x,
            y,
            size,
            size,
            0xff5470
        );
        const hitboxSize = size * Math.SQRT2;
        const hitbox = this.add.rectangle(
            x,
            y,
            hitboxSize,
            hitboxSize,
            0xffd166,
            0.06
        ).setStrokeStyle(2, 0xffd166);

        sprite.setStrokeStyle(2, 0xffd166);
        sprite.setAngle(45);
        this.obstacles.push({
            lane,
            sprite,
            hitbox,
            hitHalfHeight: hitboxSize / 2
        });
    }

    update(time, delta) {
        if (!this.partidaIniciada || this.partidaTerminada) {
            return;
        }

        const distance = OBSTACLE_SPEED * delta / 1000;

        for (const obstacle of this.obstacles) {
            obstacle.sprite.y += distance;
            obstacle.hitbox.setY(obstacle.sprite.y);
        }

        this.obstacles = this.obstacles.filter((obstacle) => {
            if (obstacle.sprite.y > this.boardHeight + obstacle.hitHalfHeight) {
                obstacle.sprite.destroy();
                obstacle.hitbox.destroy();
                return false;
            }

            return true;
        });

        // Detección de colisiones: mismo carril y solapamiento vertical.
        const colision = this.obstacles.find((obstacle) => (
            obstacle.lane === this.playerLane
            && obstacle.sprite.y + obstacle.hitHalfHeight >= this.playerTop
            && obstacle.sprite.y - obstacle.hitHalfHeight <= this.playerBottom
        ));

        this.playerHitbox.setStrokeStyle(2, colision ? 0xff304f : 0x00e5ff);
        this.obstacles.forEach((obstacle) => {
            obstacle.hitbox.setStrokeStyle(
                2,
                obstacle === colision ? 0xff304f : 0xffd166
            );
        });

        if (colision) {
            this.terminarPartida();
        }
        //
    }

    handleKeyDown(event) {
        if (!this.partidaIniciada || this.partidaTerminada) {
            return;
        }

        if (event.code === 'ArrowLeft' || event.code === 'KeyA') {
            this.movePlayer(-1);
        } else if (event.code === 'ArrowRight' || event.code === 'KeyD') {
            this.movePlayer(1);
        }
    }

    movePlayer(direction) {
        const nextLane = Phaser.Math.Clamp(
            this.playerLane + direction,
            0,
            LANE_COUNT - 1
        );

        if (nextLane === this.playerLane) {
            return;
        }

        this.playerLane = nextLane;
        const playerX = (this.playerLane + 0.5) * this.boardWidth / LANE_COUNT;
        this.avatar.setX(playerX);
        this.playerHitbox.setX(playerX);
    }

    terminarPartida() {
        this.partidaTerminada = true;
        this.time.removeEvent(this.obstacleSpawner);
        this.obstacleSpawner = null;
        this.game.events.emit(
            'survivor:over',
            Math.floor(performance.now() - this.inicioPartida)
        );
    }

    cleanupListeners() {
        this.scale.off(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        this.input.keyboard.off('keydown', this.handleKeyDown, this);
        this.game.events.off('survivor:start', this.startObstacleSpawner, this);
        this.game.events.off('survivor:restart', this.restartGame, this);
    }
}
