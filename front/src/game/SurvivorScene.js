import Phaser from 'phaser';
const LANE_COUNT = 6;

export class SurvivorScene extends Phaser.Scene {
    constructor() {
        super('SurvivorScene');
    }

    create() {
        this.scale.on(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
            this.scale.off(Phaser.Scale.Events.RESIZE, this.drawBoard, this);
        });

        this.drawBoard(this.scale.gameSize);
    }

    drawBoard({ width, height }) {
        this.children.removeAll(true);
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

        const playerLane = 2;
        const playerX = laneWidth * (playerLane + 0.5);
        const playerY = height * 0.88;
        const avatarHeight = Math.min(height * 0.09, 48);
        const avatarHalfWidth = Math.min(laneWidth * 0.18, avatarHeight * 0.46);

        const avatar = this.add.graphics();
        avatar.fillStyle(0x00e5ff, 1);
        avatar.fillTriangle(
            playerX,
            playerY - avatarHeight * 0.6,
            playerX - avatarHalfWidth,
            playerY + avatarHeight * 0.4,
            playerX + avatarHalfWidth,
            playerY + avatarHeight * 0.4
        );
    }
}
