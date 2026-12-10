import Phaser from 'phaser';

const LANE_COUNT = 6;

//Intervalo entre aparicion de obstaculos
const BASE_OBSTACLE_INTERVAL_MS = 1250;
const OBSTACLE_INTERVAL_DECREMENT_PER_SECOND = 25;
const MIN_OBSTACLE_INTERVAL_MS = 350;

//Velocidad obstaculos
const BASE_OBSTACLE_SPEED = 280;
const OBSTACLE_SPEED_INCREMENT_PER_SECOND = 20;
const MAX_OBSTACLE_SPEED = 900;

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
        this.scheduleNextObstacle();
    }

    scheduleNextObstacle() {
        if (!this.partidaIniciada || this.partidaTerminada) {
            return;
        }

        this.obstacleSpawner = this.time.delayedCall(
            this.getObstacleInterval(),
            () => {
                if (!this.partidaIniciada || this.partidaTerminada) {
                    return;
                }

                this.spawnObstacle();
                this.scheduleNextObstacle();
            }
        );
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

        sprite.setStrokeStyle(2, 0xffd166);
        sprite.setAngle(45);
        this.obstacles.push({
            lane,
            sprite,
            hitHalfHeight: hitboxSize / 2
        });
    }

    getElapsedSeconds() {
        return Math.max(0, (performance.now() - this.inicioPartida) / 1000);
    }

    getObstacleInterval() {
        return Math.max(
            MIN_OBSTACLE_INTERVAL_MS,
            BASE_OBSTACLE_INTERVAL_MS - this.getElapsedSeconds() * OBSTACLE_INTERVAL_DECREMENT_PER_SECOND
        );
    }

    getObstacleSpeed() {
        return Math.min(
            MAX_OBSTACLE_SPEED,
            BASE_OBSTACLE_SPEED + this.getElapsedSeconds() * OBSTACLE_SPEED_INCREMENT_PER_SECOND
        );
    }

    update(time, delta) {
        if (!this.partidaIniciada || this.partidaTerminada) {
            return;
        }

        const distance = this.getObstacleSpeed() * delta / 1000;

        for (const obstacle of this.obstacles) {
            obstacle.sprite.y += distance;
        }

        this.obstacles = this.obstacles.filter((obstacle) => {
            if (obstacle.sprite.y > this.boardHeight + obstacle.hitHalfHeight) {
                obstacle.sprite.destroy();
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

        if (colision) {
            this.terminarPartida();
        }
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
    }

    terminarPartida() {
        this.partidaTerminada = true;
        if (this.obstacleSpawner) {
            this.time.removeEvent(this.obstacleSpawner);
            this.obstacleSpawner = null;
        }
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
