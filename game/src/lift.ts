import Phaser from 'phaser';
import { GROUND } from './art';
import * as audio from './audio';

const SPEED = 38;

/**
 * Plataforma de grúa. Las automáticas suben y bajan solas; las manuales
 * esperan a `use()`, dan tiempo a subirse y vuelven a bajar.
 */
export class Lift {
  readonly pad: Phaser.Physics.Arcade.Image;
  state: 'low' | 'up' | 'high' | 'down' = 'low';
  private until = 0;
  private started = false;
  private draw: () => void;

  constructor(
    private scene: Phaser.Scene, readonly x: number, private low: number, private high: number,
    readonly manual: boolean,
  ) {
    this.draw = manual ? this.truckCrane() : this.towerCrane();
    this.pad = scene.physics.add.image(x, low, 'pallet').setDepth(4).setImmovable(true);
    const body = this.pad.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    // Solo se pisa por arriba: nunca aplasta ni bloquea a quien pasa por debajo.
    body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
    this.draw();
  }

  get velocity() { return (this.pad.body as Phaser.Physics.Arcade.Body).velocity.y; }
  get idle() { return this.manual && !this.started; }

  use(now: number) {
    if (!this.idle) return;
    this.started = true;
    this.until = now + 1300;
    audio.lever();
  }

  update(now: number) {
    const go = (state: Lift['state'], speed: number) => {
      this.state = state;
      this.pad.setVelocityY(speed);
      if (speed) audio.motor();
    };
    const stop = (state: Lift['state'], y: number, wait: number) => {
      go(state, 0);
      this.pad.y = y;
      this.until = now + wait;
    };
    if (this.state === 'low' && !this.idle && now > this.until) go('up', -SPEED);
    else if (this.state === 'up' && this.pad.y <= this.high) stop('high', this.high, this.manual ? 3000 : 1100);
    else if (this.state === 'high' && now > this.until) go('down', SPEED);
    else if (this.state === 'down' && this.pad.y >= this.low) {
      stop('low', this.low, 1100);
      if (this.manual) this.started = false;
    }
    this.draw();
  }

  /** Grúa torre: la plataforma cuelga de dos cables. */
  private towerCrane() {
    const top = this.high - 40;
    this.scene.add.tileSprite(this.x - 42, GROUND, 10, GROUND - top, 'lattice').setOrigin(0.5, 1).setDepth(2);
    this.scene.add.tileSprite(this.x - 60, top, 96, 8, 'lattice').setOrigin(0, 0.5).setDepth(2);
    this.scene.add.rectangle(this.x - 58, top + 8, 14, 10, 0x4a4238).setDepth(2);
    const cables = [-20, 20].map(dx => this.scene.add.rectangle(this.x + dx, top, 1, 1, 0xb9b4c9).setOrigin(0.5, 0).setDepth(2));
    return () => cables.forEach(c => c.setScale(1, Math.max(1, (this.pad?.y ?? this.low) - top)));
  }

  /** Camión grúa: un brazo que se levanta desde la cabina. */
  private truckCrane() {
    const px = this.x - 84, py = GROUND - 28;
    const arm = this.scene.add.rectangle(px, py, 1, 5, 0xd8a03a).setOrigin(0, 0.5).setDepth(2);
    const edge = this.scene.add.rectangle(px, py, 1, 1, 0xffe27a).setOrigin(0, 2.5).setDepth(2);
    this.scene.add.image(px - 6, GROUND, 'truck').setOrigin(0.5, 1).setDepth(3);
    return () => {
      const dx = this.x - px, dy = (this.pad?.y ?? this.low) - py;
      for (const part of [arm, edge]) part.setScale(Math.hypot(dx, dy), 1).setRotation(Math.atan2(dy, dx));
    };
  }
}
