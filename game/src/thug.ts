import Phaser from 'phaser';
import { HURT, PUNCH, WINDUP } from './art';

const PATROL = 28, CHASE = 52, SIGHT = 90, REACH = 22;

/** Matón robot: patrulla, persigue si ve a Marco y avisa antes de cada golpe. */
export class Thug extends Phaser.Physics.Arcade.Sprite {
  hp = 3;
  private mode: 'patrol' | 'windup' | 'recover' | 'stun' | 'down' = 'patrol';
  private until = 0;
  private dir = -1;

  constructor(scene: Phaser.Scene, readonly id: number, private home: number, private min: number, private max: number, y: number) {
    super(scene, home, y, 'thug', 0);
    scene.add.existing(this);
    scene.physics.add.existing(this);
    this.body!.setSize(10, 30).setOffset(11, 6);
    this.setDepth(5);
  }

  get down() { return this.mode === 'down'; }

  reset() {
    if (this.down) return;
    this.hp = 3;
    this.mode = 'patrol';
    this.setX(this.home).clearTint();
  }

  halt() {
    if (this.down) return;
    this.mode = 'patrol';
    this.setVelocityX(0).clearTint().play('thug-idle', true);
  }

  /** Devuelve true si el golpe lo tumba. */
  hurt(from: number, now: number) {
    this.hp--;
    const away = Math.sign(this.x - from) || 1;
    this.anims.stop();
    this.setFrame(HURT).setVelocity(away * 90, -60).setFlipX(away > 0).setTintFill(0xffffff);
    this.scene.time.delayedCall(50, () => this.clearTint());
    if (this.hp > 0) {
      this.mode = 'stun';
      this.until = now + 380;
      return false;
    }
    this.knockOut();
    return true;
  }

  knockOut() {
    this.mode = 'down';
    this.body!.enable = false;
    this.scene.tweens.add({ targets: this, angle: this.flipX ? 90 : -90, y: this.y + 12, duration: 220 });
    this.scene.tweens.add({ targets: this, alpha: 0, delay: 350, duration: 250 });
  }

  think(now: number, marco: Phaser.Physics.Arcade.Sprite, strike: (from: number) => void) {
    if (this.down) return;
    const dx = marco.x - this.x;
    const near = Math.abs(marco.y - this.y) < 24;

    if (this.mode === 'windup' && now > this.until) {
      this.setFrame(PUNCH).clearTint();
      if (near && Math.abs(dx) < REACH + 4 && Math.sign(dx) === this.dir) strike(this.x);
      this.mode = 'recover';
      this.until = now + 550;
    } else if (this.mode !== 'patrol' && now > this.until) {
      this.mode = 'patrol';
    }
    if (this.mode !== 'patrol') {
      this.setVelocityX(this.mode === 'stun' ? this.body!.velocity.x * 0.92 : 0);
      return;
    }

    const sees = near && Math.abs(dx) < SIGHT && marco.x > this.min - 40 && marco.x < this.max + 40;
    if (sees) this.dir = Math.sign(dx) || this.dir;
    else if (this.x <= this.min) this.dir = 1;
    else if (this.x >= this.max) this.dir = -1;
    this.setFlipX(this.dir < 0);

    if (sees && Math.abs(dx) < REACH) {
      this.mode = 'windup';
      this.until = now + 420;
      this.anims.stop();
      this.setVelocityX(0).setFrame(WINDUP).setTint(0xffb080);
      return;
    }
    this.setVelocityX(this.dir * (sees ? CHASE : PATROL));
    this.play('thug-run', true);
    this.anims.timeScale = sees ? 0.7 : 0.4;
  }
}
