import Phaser from 'phaser';

const LANE_COUNT = 6;
const HITBOX_SCALE = 0.82;
const MOVE_TWEEN_DURATION_MS = 70;
const GAME_OVER_DELAY_MS = 260;
const SPEED_LINE_COUNT = 12;

//Intervalo entre aparicion de obstaculos
const BASE_OBSTACLE_INTERVAL_MS = 1250;
const MIN_OBSTACLE_INTERVAL_MS = 170;
const OBSTACLE_INTERVAL_DECREMENT_PER_SECOND = (BASE_OBSTACLE_INTERVAL_MS - MIN_OBSTACLE_INTERVAL_MS) / 60;

//Velocidad obstaculos
const BASE_OBSTACLE_SPEED = 280;
const MAX_OBSTACLE_SPEED = 900;
const OBSTACLE_SPEED_INCREMENT_PER_SECOND = (MAX_OBSTACLE_SPEED - BASE_OBSTACLE_SPEED) / 120;

export class SurvivorScene extends Phaser.Scene {
    constructor() {
        super('SurvivorScene');
    }

    create() {
        this.playerLane = 2;
        this.obstacles = [];
        this.speedLines = [];
        this.moveTween = null;
        this.obstacleSpawner = null;
        this.gameOverTimer = null;
        this.partidaIniciada = false;
        this.partidaTerminada = false;
        this.maxSpawnAnnounced = false;
        this.maxSpeedAnnounced = false;
        this.scale.on(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        this.input.keyboard.on('keydown', this.handleKeyDown, this);
        this.game.events.on('survivor:start', this.startObstacleSpawner, this);
        this.game.events.on('survivor:restart', this.restartGame, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners, this);
        this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupListeners, this);

        this.drawBoard(this.scale.gameSize);
    }

    drawBoard({ width, height }) {
        const previousHeight = this.boardHeight || height;
        const existingObstacles = this.obstacles.map((obstacle) => ({
            lane: obstacle.lane,
            yRatio: obstacle.sprite.y / previousHeight
        }));

        this.moveTween?.stop();
        this.moveTween = null;
        this.children.removeAll(true);
        this.boardWidth = width;
        this.boardHeight = height;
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

        this.createSpeedLines(width, height);

        const playerX = laneWidth * (this.playerLane + 0.5);
        const playerY = height * 0.88;
        const avatarHeight = Math.min(height * 0.09, 48);
        const avatarHalfWidth = Math.min(laneWidth * 0.18, avatarHeight * 0.46);
        this.avatarHalfWidth = avatarHalfWidth;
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

        this.obstacles = existingObstacles.map(({ lane, yRatio }) => (
            this.createObstacle(lane, yRatio * height)
        ));
    }

    createSpeedLines(width, height) {
        this.speedLines = [];

        for (let i = 0; i < SPEED_LINE_COUNT; i += 1) {
            const lineHeight = Phaser.Math.Between(22, 46);
            const x = Phaser.Math.Between(12, Math.max(12, Math.floor(width - 12)));
            const y = Phaser.Math.Between(0, Math.max(1, Math.floor(height)));
            const sprite = this.add.rectangle(x, y, 2, lineHeight, 0x34415f, 0.35);

            this.speedLines.push({
                sprite,
                height: lineHeight,
                speedFactor: Phaser.Math.FloatBetween(0.45, 0.75)
            });
        }
    }

    startObstacleSpawner() {
        if (this.partidaIniciada) {
            return;
        }

        this.partidaIniciada = true;
        this.maxSpawnAnnounced = false;
        this.maxSpeedAnnounced = false;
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

        if (this.gameOverTimer) {
            this.time.removeEvent(this.gameOverTimer);
        }

        this.moveTween?.stop();
        this.moveTween = null;
        this.obstacleSpawner = null;
        this.gameOverTimer = null;
        this.obstacles = [];
        this.partidaIniciada = false;
        this.partidaTerminada = false;
        this.playerLane = 2;
        this.drawBoard(this.scale.gameSize);
        this.startObstacleSpawner();
    }

    createObstacle(lane, y = null) {
        const laneWidth = this.boardWidth / LANE_COUNT;
        const size = Math.min(laneWidth * 0.35, 44);
        const x = laneWidth * (lane + 0.5);
        const sprite = this.add.rectangle(
            x,
            y ?? -size,
            size,
            size,
            0xff5470
        );
        const hitboxSize = size * Math.SQRT2 * HITBOX_SCALE;

        sprite.setStrokeStyle(2, 0xffd166);
        sprite.setAngle(45);

        return {
            lane,
            sprite,
            hitHalfHeight: hitboxSize / 2
        };
    }

    spawnObstacle() {
        const lane = Phaser.Math.Between(0, LANE_COUNT - 1);
        this.obstacles.push(this.createObstacle(lane));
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

        const speed = this.getObstacleSpeed();
        const distance = speed * delta / 1000;

        this.updateSpeedLines(speed, delta);
        this.checkMilestones();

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

        // Detección de colisiones: solapamiento real (X e Y) respecto a la posición visual actual.
        const colision = this.obstacles.find((obstacle) => (
            Math.abs(obstacle.sprite.x - this.avatar.x) <= this.avatarHalfWidth + obstacle.hitHalfHeight
            && obstacle.sprite.y + obstacle.hitHalfHeight >= this.playerTop
            && obstacle.sprite.y - obstacle.hitHalfHeight <= this.playerBottom
        ));

        if (colision) {
            this.terminarPartida();
        }
    }

    updateSpeedLines(speed, delta) {
        const dt = delta / 1000;

        for (const line of this.speedLines) {
            line.sprite.y += speed * line.speedFactor * dt;

            if (line.sprite.y - line.height / 2 > this.boardHeight) {
                line.sprite.y = -line.height / 2;
                line.sprite.x = Phaser.Math.Between(12, Math.max(12, Math.floor(this.boardWidth - 12)));
            }
        }
    }

    checkMilestones() {
        const elapsedSeconds = this.getElapsedSeconds();

        if (!this.maxSpawnAnnounced && elapsedSeconds >= 60) {
            this.maxSpawnAnnounced = true;
            this.showMilestone('¡Spawneo máximo!', '#ffd166');
        }

        if (!this.maxSpeedAnnounced && elapsedSeconds >= 120) {
            this.maxSpeedAnnounced = true;
            this.showMilestone('¡Velocidad máxima!', '#ff5470');
        }
    }

    showMilestone(label, color) {
        const y = Math.max(72, this.boardHeight * 0.14);
        const banner = this.add.text(this.boardWidth / 2, y, label, {
            fontFamily: 'Orbitron, sans-serif',
            fontSize: '18px',
            fontStyle: 'bold',
            color,
            stroke: '#05060f',
            strokeThickness: 4
        }).setOrigin(0.5).setAlpha(0);

        this.tweens.add({
            targets: banner,
            alpha: 1,
            duration: 180,
            ease: 'Cubic.easeOut',
            onComplete: () => {
                this.tweens.add({
                    targets: banner,
                    alpha: 0,
                    y: y - 16,
                    delay: 1300,
                    duration: 350,
                    ease: 'Cubic.easeIn',
                    onComplete: () => banner.destroy()
                });
            }
        });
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

        this.moveTween?.stop();
        this.avatar.setAngle(direction * 10);
        this.moveTween = this.tweens.add({
            targets: this.avatar,
            x: playerX,
            angle: 0,
            duration: MOVE_TWEEN_DURATION_MS,
            ease: 'Cubic.easeOut',
            onComplete: () => {
                this.moveTween = null;
            }
        });
    }

    terminarPartida() {
        if (this.partidaTerminada) {
            return;
        }

        this.partidaTerminada = true;
        if (this.obstacleSpawner) {
            this.time.removeEvent(this.obstacleSpawner);
            this.obstacleSpawner = null;
        }

        const elapsedMs = Math.floor(performance.now() - this.inicioPartida);
        this.moveTween?.stop();
        this.moveTween = null;
        this.avatar.setAngle(0);

        this.cameras.main.shake(220, 0.012);
        const impactRing = this.add.circle(this.avatar.x, this.avatar.y, 10, 0xff5470, 0.35);
        impactRing.setStrokeStyle(3, 0xffd166);
        this.tweens.add({
            targets: impactRing,
            scale: 3.2,
            alpha: 0,
            duration: 240,
            ease: 'Cubic.easeOut',
            onComplete: () => impactRing.destroy()
        });

        this.gameOverTimer = this.time.delayedCall(GAME_OVER_DELAY_MS, () => {
            this.gameOverTimer = null;
            this.game.events.emit('survivor:over', elapsedMs);
        });
    }

    cleanupListeners() {
        if (this.obstacleSpawner) {
            this.time.removeEvent(this.obstacleSpawner);
            this.obstacleSpawner = null;
        }
        if (this.gameOverTimer) {
            this.time.removeEvent(this.gameOverTimer);
            this.gameOverTimer = null;
        }
        this.moveTween?.stop();
        this.moveTween = null;
        this.scale.off(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        this.input.keyboard.off('keydown', this.handleKeyDown, this);
        this.game.events.off('survivor:start', this.startObstacleSpawner, this);
        this.game.events.off('survivor:restart', this.restartGame, this);
    }
}
