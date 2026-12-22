import Phaser from 'phaser';
import { createTextures, W, H, WORLD, GROUND, IDLE, RUN, JUMP, FALL } from './art';
import * as audio from './audio';

const WALK = 70, SPRINT = 125, JUMP_SPEED = 290;

class Street extends Phaser.Scene {
  private marco!: Phaser.Physics.Arcade.Sprite;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  private airborne = false;
  private lastGround = 0;
  private jumpAsked = -1000;
  private padJump = false;
  private touch = { left: false, right: false, jump: false };

  create() {
    createTextures(this);
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0);
    this.add.image(0, 0, 'far').setOrigin(0).setScrollFactor(0.2, 1);
    this.add.image(0, 0, 'mid').setOrigin(0).setScrollFactor(0.45, 1);
    this.add.image(0, 0, 'near').setOrigin(0).setScrollFactor(0.75, 1);
    this.neon(150, 112, 'CASINO', '#ff4fa3');
    this.neon(520, 96, 'HOTEL', '#4fe3ff');
    this.neon(930, 118, 'BAR', '#ffd34f');
    this.neon(1330, 100, 'CLUB', '#b47bff');
    this.add.image(0, GROUND, 'street').setOrigin(0);

    for (let x = 90; x < WORLD; x += 260) {
      this.add.image(x, GROUND, 'lamp').setOrigin(0.5, 1);
      this.glow(x, GROUND - 68, 0xffd08a, 0.9);
      this.glow(x, GROUND + 4, 0xffd08a, 0.5).setScale(0.9, 0.2);
    }

    const solids = this.physics.add.staticGroup();
    solids.add(this.add.zone(WORLD / 2, GROUND + 14, WORLD, 28));
    const put = (x: number, y: number, key: string) => solids.create(x, y, key).setOrigin(0.5, 1).refreshBody();
    put(300, GROUND, 'crate');
    put(440, GROUND, 'barrel');
    put(640, GROUND, 'crate'); put(660, GROUND, 'crate'); put(660, GROUND - 18, 'crate');
    put(1120, GROUND, 'barrel'); put(1136, GROUND, 'barrel');

    // Escaleras de emergencia: se atraviesan desde abajo.
    const ledges = this.physics.add.staticGroup();
    for (const [x, y] of [[730, 140], [820, 108], [920, 132], [1220, 144], [1300, 112]]) {
      const body = ledges.create(x, y, 'ledge').body as Phaser.Physics.Arcade.StaticBody;
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
    }

    this.marco = this.physics.add.sprite(60, GROUND - 18, 'marco', 0).setDepth(5);
    this.marco.body!.setSize(10, 30).setOffset(7, 6);
    this.marco.setCollideWorldBounds(true);
    this.physics.world.setBounds(0, 0, WORLD, H);
    this.physics.add.collider(this.marco, solids);
    this.physics.add.collider(this.marco, ledges);

    const anim = (key: string, frames: number[], frameRate: number) =>
      this.anims.create({ key, frames: frames.map(frame => ({ key: 'marco', frame })), frameRate, repeat: -1 });
    anim('idle', IDLE, 2);
    anim('run', RUN, 12);
    this.marco.on(Phaser.Animations.Events.ANIMATION_UPDATE,
      (a: Phaser.Animations.Animation, f: Phaser.Animations.AnimationFrame) => {
        if (a.key === 'run' && (f.index === 1 || f.index === 5)) audio.step();
      });

    this.rain();
    this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(20);
    this.add.text(6, 5, 'Mover: ← →   Correr: Shift / R2   Saltar: espacio / A   Sonido: M', {
      fontFamily: 'monospace', fontSize: '8px', color: '#b9b4c9',
    }).setScrollFactor(0).setDepth(21);

    this.cameras.main.setBounds(0, 0, WORLD, H).startFollow(this.marco, true, 0.12, 0.12);

    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,A,D,W,SHIFT,SPACE') as Street['keys'];
    kb.on('keydown', () => audio.startAudio());
    kb.on('keydown-M', () => audio.toggleMute());
    this.input.on('pointerdown', () => audio.startAudio());
    if (this.sys.game.device.input.touch) this.touchButtons();
  }

  private touchButtons() {
    this.input.addPointer(2);
    const button = (x: number, label: string, name: keyof Street['touch']) => {
      const b = this.add.circle(x, H - 24, 19, 0xffffff, 0.12).setScrollFactor(0).setDepth(22).setInteractive();
      this.add.text(x, H - 24, label, { fontFamily: 'monospace', fontSize: '14px', color: '#eeeaf4' })
        .setOrigin(0.5).setScrollFactor(0).setDepth(23);
      const set = (down: boolean) => () => { this.touch[name] = down; };
      b.on('pointerdown', set(true)).on('pointerover', (p: Phaser.Input.Pointer) => p.isDown && set(true)())
        .on('pointerup', set(false)).on('pointerout', set(false));
      if (name === 'jump') b.on('pointerdown', () => { this.jumpAsked = this.time.now; });
    };
    button(28, '◀', 'left');
    button(74, '▶', 'right');
    button(W - 30, '▲', 'jump');
  }

  private glow(x: number, y: number, tint: number, alpha: number) {
    return this.add.image(x, y, 'glow').setTint(tint).setAlpha(alpha).setBlendMode(Phaser.BlendModes.ADD);
  }

  private neon(x: number, y: number, label: string, color: string) {
    const halo = this.glow(x, y, Phaser.Display.Color.HexStringToColor(color).color, 0.55).setScale(1, 0.6);
    const sign = this.add.text(x, y, label, {
      fontFamily: 'monospace', fontSize: '14px', fontStyle: 'bold', color,
      backgroundColor: '#12091f', padding: { x: 4, y: 1 },
    }).setOrigin(0.5);
    this.time.addEvent({
      delay: 90, loop: true, callback: () => {
        const on = Math.random() > 0.04;
        sign.setAlpha(on ? 1 : 0.35);
        halo.setAlpha(on ? 0.55 : 0.1);
      },
    });
  }

  private rain() {
    this.add.particles(0, -8, 'drop', {
      x: { min: 0, max: W + 80 }, speedY: { min: 280, max: 360 }, speedX: -60, rotate: 10,
      lifespan: 650, quantity: 3, frequency: 16, advance: 700,
    }).setScrollFactor(0).setDepth(10);
    this.add.particles(0, GROUND, 'splash', {
      x: { min: 0, max: WORLD }, speedY: { min: -30, max: -10 }, speedX: { min: -15, max: 15 },
      gravityY: 160, lifespan: 220, quantity: 4, frequency: 30, alpha: { start: 0.7, end: 0 },
    }).setDepth(9);
  }

  update(time: number) {
    const k = this.keys, pad = this.input.gamepad?.getPad(0);
    const stick = pad?.leftStick.x ?? 0;
    const t = this.touch;
    const dir = (k.RIGHT.isDown || k.D.isDown || stick > 0.25 || t.right ? 1 : 0)
      - (k.LEFT.isDown || k.A.isDown || stick < -0.25 || t.left ? 1 : 0);
    // En pantalla táctil Marco va siempre corriendo.
    const running = k.SHIFT.isDown || (pad?.R2 ?? 0) > 0.3 || t.left || t.right;
    const body = this.marco.body as Phaser.Physics.Arcade.Body;
    const onGround = body.blocked.down || body.touching.down;

    const padJump = !!pad?.A;
    if ([k.SPACE, k.UP, k.W].some(key => Phaser.Input.Keyboard.JustDown(key)) || (padJump && !this.padJump))
      this.jumpAsked = time;
    if (padJump || pad?.R2) audio.startAudio();
    this.padJump = padJump;
    if (onGround) this.lastGround = time;

    this.marco.setVelocityX(dir * (running ? SPRINT : WALK));
    if (dir) this.marco.setFlipX(dir < 0);

    // Margen de tolerancia para que el salto responda bien.
    if (time - this.jumpAsked < 110 && time - this.lastGround < 90) {
      this.marco.setVelocityY(-JUMP_SPEED);
      this.jumpAsked = this.lastGround = -1000;
      audio.jump();
    }

    if (!onGround) {
      this.marco.anims.stop();
      this.marco.setFrame(body.velocity.y < 0 ? JUMP : FALL);
    } else {
      if (this.airborne) audio.land();
      this.marco.anims.play(dir ? 'run' : 'idle', true);
      this.marco.anims.timeScale = dir && !running ? 0.7 : 1;
    }
    this.airborne = !onGround;
  }
}

new Phaser.Game({
  type: Phaser.AUTO,
  width: W,
  height: H,
  pixelArt: true,
  backgroundColor: '#07050d',
  input: { gamepad: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: 700 } } },
  scene: Street,
});
