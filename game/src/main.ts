import Phaser from 'phaser';
import { createTextures, W, H, WORLD, WORLD_H, GROUND, IDLE, RUN, JUMP, FALL, PUNCH, HURT, KICK } from './art';
import { Dialog } from './dialog';
import { Thug } from './thug';
import { Lift } from './lift';
import * as audio from './audio';

const WALK = 70, SPRINT = 125, MAX_HP = 5;
// Salto: corriendo se llega algo más alto, y al soltar el botón se corta la subida.
const GRAVITY = 900, JUMP_WALK = 280, JUMP_RUN = 300, JUMP_CUT = 190;
const HIT_POINTS = 10, WRECK_POINTS = 50;
const FLOOR = GROUND - 18;

// Recorrido del nivel, de izquierda a derecha.
const VAGABOND = 330, MERCHANT = 2990, ESCAPE = 3600, ANDRE = 3725;
const CHECKPOINTS = [110, 720, 1240, 1590, 2060, 2735];
const PUDDLES = [200, 480, 800, 2530, 3300];
const PROPS: [number, number, string][] = [
  [420, 0, 'trash'], [570, 0, 'crate'],
  [1010, 0, 'crate'], [1030, 0, 'crate'], [1030, 18, 'crate'], [1090, 0, 'barrel'], [1160, 0, 'barrel'], [1174, 0, 'barrel'],
  [1615, 0, 'crate'], [1635, 0, 'crate'],
  [2430, 0, 'crate'], [2710, 0, 'trash'],
  [3160, 0, 'crate'], [3380, 0, 'barrel'], [3490, 0, 'trash'],
];
const LEDGES: [number, number][] = [[1690, 140], [1780, 108], [1876, 108], [1976, 132]];
// Grúas y los muros que solo se pasan con ellas.
const WALLS = [1430, 2280];
const TOWER = 1382, TRUCK = 2230, PANEL = 2182;
/** Los combos están programados, pero se estrenan en un nivel posterior. */
const COMBOS = false;
const THUGS: [home: number, min: number, max: number][] = [
  [880, 800, 950], [1880, 1720, 2050], [2610, 2500, 2680],
  // Junto a la tienda: dos en la entrada y uno en la ruta de huida.
  [2825, 2805, 2875], [2870, 2810, 2880], [3280, 3210, 3340],
  // Al otro lado de cada muro.
  [1510, 1470, 1555], [2350, 2310, 2400],
];
const BILLS: [number, number][] = [[570, 150], [1030, 130], [1780, 88], [1876, 88], [2430, 150], [2710, 150], [1430, 62], [2280, 62]];

interface Save {
  checkpoint: number;
  money: number;
  score: number;
  bills: number[];
  downed: number[];
  vagabond: '' | 'gave' | 'refused';
  method: '' | 'peace' | 'violence';
  paid: boolean;
  intro: boolean;
}
const fresh = (): Save => ({
  checkpoint: 0, money: 10, score: 0, bills: [], downed: [], vagabond: '', method: '', paid: false, intro: false,
});

// Si la página se actualiza con la partida en marcha, se conserva el progreso.
const hot = (window as any).claude?.hot;
let save: Save = { ...fresh(), ...(hot?.data ?? {}) };
hot?.snapshot?.(() => save);

class Level extends Phaser.Scene {
  private marco!: Phaser.Physics.Arcade.Sprite;
  private merchant!: Phaser.GameObjects.Sprite;
  private andre!: Phaser.GameObjects.Sprite;
  private thugs: Thug[] = [];
  private dialog!: Dialog;
  private keys!: Record<string, Phaser.Input.Keyboard.Key>;
  /** Teclas pulsadas desde el último fotograma: así no se pierde ningún toque rápido. */
  private taps = new Set<string>();
  private touch = { left: false, right: false, jump: false, punch: false, use: false };
  private buttons: Phaser.GameObjects.GameObject[] = [];
  private isTouch = false;

  private hp = MAX_HP;
  private hearts: Phaser.GameObjects.Image[] = [];
  private cash!: Phaser.GameObjects.Text;
  private points!: Phaser.GameObjects.Text;
  private sparks!: Phaser.GameObjects.Particles.ParticleEmitter;
  private hint!: Phaser.GameObjects.Text;

  private airborne = false;
  /** Subiendo por un salto que aún se puede acortar. */
  private rising = false;
  private lifts: Lift[] = [];
  /** Grúa sobre la que va Marco y cuándo la pisó por última vez. */
  private ride?: Lift;
  private rideAt = -1000;
  private useMark!: Phaser.GameObjects.Text;
  private useButton: Phaser.GameObjects.GameObject[] = [];
  private combo = 0;
  private comboUntil = 0;
  private comboText!: Phaser.GameObjects.Text;
  private touchJumpHeld = false;
  private lastGround = 0;
  private jumpAsked = -1000;
  private punchUntil = 0;
  private punchReady = 0;
  private striking = false;
  private safeUntil = 0;
  private staggerUntil = 0;
  private wet = false;
  /** Pulsaciones del mando en el fotograma anterior. */
  private pad = { a: false, x: false, y: false, up: false, down: false };
  private scripted = false;
  private chase = false;
  private ended = false;

  create() {
    Object.assign(this, {
      thugs: [], buttons: [], useButton: [], lifts: [], ride: undefined, rideAt: -1000, combo: 0, comboUntil: 0, hearts: [], hp: MAX_HP, scripted: false, chase: false, ended: false, airborne: false, rising: false, striking: false, touchJumpHeld: false, replay: undefined,
      safeUntil: 0, staggerUntil: 0, punchUntil: 0, punchReady: 0, jumpAsked: -1000,
      touch: { left: false, right: false, jump: false, punch: false, use: false },
    });
    if (!this.textures.exists('marco')) {
      createTextures(this);
      for (const who of ['marco', 'thug', 'merchant']) {
        const anim = (key: string, frames: number[], frameRate: number) => this.anims.create({
          key: `${who}-${key}`, frames: frames.map(frame => ({ key: who, frame })), frameRate, repeat: -1,
        });
        anim('idle', IDLE, 2);
        anim('run', RUN, 12);
      }
      for (const who of ['andre', 'vagabond'])
        this.anims.create({ key: `${who}-idle`, frames: IDLE.map(frame => ({ key: who, frame })), frameRate: 1.5, repeat: -1 });
    }

    this.city();
    this.physics.world.setBounds(0, 0, WORLD, WORLD_H);
    const [solids, ledges] = this.obstacles();

    this.add.sprite(VAGABOND, FLOOR, 'vagabond').setDepth(4).setFlipX(true).play('vagabond-idle');
    this.andre = this.add.sprite(ANDRE, FLOOR, 'andre').setDepth(4).setFlipX(true).play('andre-idle');
    this.merchant = this.add.sprite(MERCHANT, FLOOR, 'merchant').setDepth(4).setFlipX(true).play('merchant-idle');

    this.marco = this.physics.add.sprite(CHECKPOINTS[save.checkpoint], FLOOR, 'marco', 0).setDepth(6);
    this.marco.body!.setSize(10, 30).setOffset(11, 6);
    this.marco.setCollideWorldBounds(true);
    this.physics.add.collider(this.marco, solids);
    this.physics.add.collider(this.marco, ledges);

    this.lifts = [new Lift(this, TOWER, GROUND - 8, 84, false), new Lift(this, TRUCK, GROUND - 8, 84, true)];
    for (const lift of this.lifts)
      this.physics.add.collider(this.marco, lift.pad, () => {
        if (!this.marco.body!.touching.down) return;
        this.ride = lift;
        this.rideAt = this.time.now;
      });
    this.add.image(PANEL, GROUND, 'panel').setOrigin(0.5, 1).setDepth(4);
    this.useMark = this.add.text(PANEL, GROUND - 38, '', {
      fontFamily: 'monospace', fontSize: '9px', fontStyle: 'bold', color: '#0d0817', backgroundColor: '#ffd34f', padding: { x: 3, y: 1 },
    }).setOrigin(0.5).setDepth(7);
    this.tweens.add({ targets: this.useMark, y: GROUND - 42, duration: 450, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    this.marco.on(Phaser.Animations.Events.ANIMATION_UPDATE,
      (a: Phaser.Animations.Animation, f: Phaser.Animations.AnimationFrame) => {
        if (a.key === 'marco-run' && (f.index === 1 || f.index === 5)) this.wet ? audio.splash() : audio.step();
      });

    THUGS.forEach(([home, min, max], i) => {
      if (save.downed.includes(i)) return;
      const t = new Thug(this, i, home, min, max, FLOOR);
      this.physics.add.collider(t, solids);
      this.thugs.push(t);
    });

    BILLS.forEach(([x, y], i) => {
      if (save.bills.includes(i)) return;
      const bill = this.physics.add.staticImage(x, y, 'bill').setDepth(5);
      this.tweens.add({ targets: bill, y: y - 3, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
      this.physics.add.overlap(this.marco, bill, () => {
        bill.destroy();
        save.bills.push(i);
        this.earn(5);
      });
    });

    this.rain();
    this.hud();
    this.dialog = new Dialog(this);
    this.controls();
    this.cameras.main.setBounds(0, 0, WORLD, WORLD_H).startFollow(this.marco, true, 0.12, 0.12).fadeIn(500);

    if (!save.intro) void this.intro();
  }

  // ---------- Escenario ----------

  private city() {
    this.add.image(0, 0, 'sky').setOrigin(0).setScrollFactor(0);
    this.add.image(0, 0, 'far').setOrigin(0).setScrollFactor(0.2, 1);
    this.add.image(0, 0, 'mid').setOrigin(0).setScrollFactor(0.45, 1);
    this.add.image(0, 0, 'near').setOrigin(0).setScrollFactor(0.75, 1);

    // El callejón: muros de ladrillo más bajos en la zona de plataformas.
    for (const [x, w, h] of [[760, 420, 96], [1290, 270, 88], [2110, 360, 88], [1560, 560, 72], [2470, 1060, 104]]) {
      this.add.tileSprite(x, GROUND, w, h, 'bricks').setOrigin(0, 1);
      this.add.rectangle(x, GROUND - h, w, 2, 0x5a4470).setOrigin(0);
    }
    this.add.image(MERCHANT + 10, GROUND, 'shop').setOrigin(0.5, 1);
    this.glow(MERCHANT - 10, GROUND - 30, 0xffb45a, 0.35).setScale(1.3, 0.9);

    this.neon(150, 112, 'CASINO', '#ff4fa3');
    this.neon(560, 96, 'HOTEL', '#4fe3ff');
    this.neon(1210, 80, 'BAR', '#ffd34f');
    this.neon(2590, 108, 'CLUB', '#b47bff');
    this.neon(1500, 118, 'OBRAS', '#ffd34f');
    this.neon(2370, 118, 'DESGUACE', '#ff4fa3');
    this.neon(MERCHANT - 18, GROUND - 82, 'TIENDA', '#ffb45a');
    this.neon(3650, 100, 'GARAJE', '#4fe3ff');
    this.add.image(0, GROUND, 'street').setOrigin(0);

    for (const x of [90, 350, 2080, 680, 1220, 2460, 3600, 3790]) {
      this.add.image(x, GROUND, 'lamp').setOrigin(0.5, 1);
      this.glow(x, GROUND - 68, 0xffd08a, 0.9);
      this.glow(x, GROUND + 4, 0xffd08a, 0.5).setScale(0.9, 0.2);
    }
    for (const x of PUDDLES) this.add.image(x, GROUND + 3, 'puddle');
    this.add.image(3785, GROUND + 6, 'car').setOrigin(0.5, 1).setDepth(3);
    this.add.image(0, 0, 'vignette').setOrigin(0).setScrollFactor(0).setDepth(20);
  }

  private obstacles() {
    const solids = this.physics.add.staticGroup();
    solids.add(this.add.zone(WORLD / 2, GROUND + 14, WORLD, 28));
    for (const [x, up, key] of PROPS) solids.create(x, GROUND - up, key).setOrigin(0.5, 1).refreshBody();
    for (const x of WALLS) solids.create(x, GROUND, 'wall').setOrigin(0.5, 1).refreshBody();
    // Escaleras de emergencia: se atraviesan desde abajo.
    const ledges = this.physics.add.staticGroup();
    for (const [x, y] of LEDGES) {
      const body = ledges.create(x, y, 'ledge').body as Phaser.Physics.Arcade.StaticBody;
      body.checkCollision.down = body.checkCollision.left = body.checkCollision.right = false;
    }
    return [solids, ledges];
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
    this.sparks = this.add.particles(0, 0, 'spark', {
      speed: { min: 50, max: 170 }, angle: { min: 200, max: 340 }, gravityY: 420, lifespan: { min: 180, max: 420 },
      scale: { start: 1, end: 0.3 }, tint: [0xffffff, 0xffe27a, 0xffa23a], blendMode: 'ADD', emitting: false,
    }).setDepth(11);
    this.add.particles(0, GROUND, 'splash', {
      x: { min: 0, max: WORLD }, speedY: { min: -30, max: -10 }, speedX: { min: -15, max: 15 },
      gravityY: 160, lifespan: 220, quantity: 8, frequency: 30, alpha: { start: 0.7, end: 0 },
    }).setDepth(9);
  }

  // ---------- Interfaz ----------

  private hud() {
    for (let i = 0; i < MAX_HP; i++)
      this.hearts.push(this.add.image(8 + i * 10, 8, 'heart').setOrigin(0).setScrollFactor(0).setDepth(21));
    const font = { fontFamily: 'monospace', fontSize: '10px', color: '#8fd69a' };
    this.cash = this.add.text(W - 8, 5, '', font).setOrigin(1, 0).setScrollFactor(0).setDepth(21);
    this.points = this.add.text(W / 2, 5, '', { ...font, color: '#ffd34f' }).setOrigin(0.5, 0).setScrollFactor(0).setDepth(21);
    this.comboText = this.add.text(W / 2 + 26, 5, '', { ...font, fontStyle: 'bold', color: '#ff8fc4' }).setScrollFactor(0).setDepth(21);
    this.hint = this.add.text(W / 2, 24, '', { ...font, fontSize: '9px', color: '#eeeaf4', backgroundColor: '#0d0817cc', padding: { x: 5, y: 2 } })
      .setOrigin(0.5, 0).setScrollFactor(0).setDepth(21);
    // El navegador solo deja pasar a pantalla completa al soltar el dedo o el ratón.
    if (this.scale.fullscreen.available)
      this.add.image(72, 11, 'fullscreen').setScrollFactor(0).setDepth(32).setAlpha(0.75)
        .setInteractive(new Phaser.Geom.Rectangle(-8, -7, 27, 23), Phaser.Geom.Rectangle.Contains)
        .on('pointerup', () => this.scale.toggleFullscreen());
    this.refresh();
  }

  private refresh() {
    this.hearts.forEach((h, i) => h.setTint(i < this.hp ? 0xff4f6f : 0x3a2a44));
    this.cash.setText(`$${save.money}`);
    this.points.setText(String(save.score).padStart(6, '0'));
  }

  private earn(amount: number) {
    save.money += amount;
    audio.coin();
    this.refresh();
  }

  /** Suma puntos y los deja flotando sobre el golpe. */
  private award(points: number, x: number, y: number, big = false) {
    save.score += points;
    this.refresh();
    const t = this.add.text(x, y, '+' + points, {
      fontFamily: 'monospace', fontSize: big ? '11px' : '9px', fontStyle: 'bold', color: big ? '#ffd34f' : '#ffffff',
      stroke: '#0d0817', strokeThickness: 2,
    }).setOrigin(0.5).setDepth(12);
    this.tweens.add({
      targets: t, y: y - (big ? 34 : 18), alpha: { from: 1, to: 0 }, ease: 'Quad.in',
      duration: big ? 1100 : 600, onComplete: () => t.destroy(),
    });
  }

  private smoke(x: number, y: number) {
    for (const [dx, delay, size] of [[0, 0, 1.2], [-7, 90, 0.8], [7, 160, 0.9]]) {
      const s = this.add.image(x + dx, y, 'smoke').setDepth(8).setScale(size * 0.5);
      this.tweens.add({ targets: s, y: y - 40, x: x + dx * 1.8, scale: size * 1.3, delay, duration: 1000, ease: 'Sine.out' });
      this.tweens.add({ targets: s, alpha: 0, delay: delay + 500, duration: 500, onComplete: () => s.destroy() });
    }
  }

  private canUse() {
    return this.lifts[1].idle && Math.abs(this.marco.x - PANEL) < 24 && this.marco.y > FLOOR - 20;
  }

  private showHint() {
    const x = this.marco.x;
    const t = this.isTouch;
    let text = '';
    if (this.chase) text = t ? '¡Que no escape!' : '¡Que no escape!  Shift / R2: correr';
    else if (x < 180) text = t ? '◀ ▶ moverse' : '← → moverse    Shift: correr';
    else if (x > 370 && x < 560) text = t ? '▲ saltar' : 'Espacio: saltar';
    else if (x > 730 && x < 960 && !save.downed.includes(0)) text = t ? '✊ golpear, o salta por encima' : 'J: golpear, o salta por encima';
    else if (x > 1560 && x < 1720) text = 'Salta a las cajas y sube por las escaleras';
    else if (x > 1240 && x < 1415) text = 'Espera a que baje la grúa y súbete';
    else if (x > 2120 && x < 2265) text = this.lifts[1].idle ? (t ? 'USAR: poner en marcha la grúa' : 'E: poner en marcha la grúa') : '¡Súbete al brazo!';
    this.useMark.setText(t ? 'USAR' : 'E').setVisible(this.lifts[1].idle);
    this.useButton.forEach(b => (b as Phaser.GameObjects.Arc).setVisible(!this.scripted && this.canUse()));
    this.hint.setText(text).setVisible(!!text && !this.scripted && this.marco.y > 125);
  }

  private controls() {
    const kb = this.input.keyboard!;
    this.keys = kb.addKeys('LEFT,RIGHT,UP,DOWN,A,D,W,S,SHIFT,SPACE,ENTER') as Level['keys'];
    this.taps.clear();
    kb.on('keydown', (e: KeyboardEvent) => {
      audio.startAudio();
      if (!e.repeat) this.taps.add(e.code);
    });
    kb.on('keydown-M', () => audio.toggleMute());
    kb.on('keydown-F', () => this.scale.toggleFullscreen());
    // En móviles el sonido solo se desbloquea al levantar el dedo.
    this.input.on('pointerup', () => audio.startAudio());
    this.input.on('pointerdown', () => audio.startAudio());
    this.isTouch = this.sys.game.device.input.touch && matchMedia('(pointer: coarse)').matches;
    if (!this.isTouch) return;

    this.input.addPointer(2);
    const button = (x: number, y: number, label: string, name: keyof Level['touch'], size = '14px') => {
      const b = this.add.circle(x, y, 19, 0xffffff, 0.14).setScrollFactor(0).setDepth(22).setInteractive();
      const l = this.add.text(x, y, label, { fontFamily: 'monospace', fontSize: size, color: '#eeeaf4' })
        .setOrigin(0.5).setScrollFactor(0).setDepth(23);
      const set = (down: boolean) => () => { this.touch[name] = down; };
      b.on('pointerdown', set(true));
      // Saltar y golpear se consumen en el siguiente fotograma; moverse dura lo que dure el dedo.
      if (name === 'left' || name === 'right')
        b.on('pointerup', set(false)).on('pointerout', set(false))
          .on('pointerover', (p: Phaser.Input.Pointer) => p.isDown && set(true)());
      if (name === 'jump') {
        const hold = (on: boolean) => () => { this.touchJumpHeld = on; };
        b.on('pointerdown', hold(true)).on('pointerup', hold(false)).on('pointerout', hold(false));
      }
      this.buttons.push(b, l);
      if (name === 'use') this.useButton = [b, l];
    };
    button(26, H - 24, '◀', 'left');
    button(72, H - 24, '▶', 'right');
    button(W - 26, H - 24, '▲', 'jump');
    button(W - 70, H - 24, '✊', 'punch');
    // Solo aparece junto a algo que se pueda usar.
    button(W - 48, H - 64, 'USAR', 'use', '9px');
  }

  // ---------- Historia ----------

  /** Bloquea el control mientras dura una escena. */
  private async cutscene(run: () => Promise<void>) {
    this.scripted = true;
    Object.assign(this.touch, { left: false, right: false, jump: false, punch: false, use: false });
    this.buttons.forEach(b => (b as Phaser.GameObjects.Arc).setVisible(false));
    await run();
    if (this.ended) return;
    this.scripted = false;
    this.buttons.forEach(b => (b as Phaser.GameObjects.Arc).setVisible(true));
  }

  private wait(ms: number) {
    return new Promise<void>(r => this.time.delayedCall(ms, () => r()));
  }

  private intro() {
    return this.cutscene(async () => {
      save.intro = true;
      await this.wait(600);
      await this.dialog.say(
        ['andre', 'Tu primer encargo de verdad, Marco. El de la tienda, al final del callejón, nos debe cincuenta dólares.'],
        ['andre', 'Cóbralos. Cómo lo hagas es cosa tuya. Te espero al otro lado con el coche.'],
      );
    });
  }

  private vagabond() {
    return this.cutscene(async () => {
      const pick = await this.dialog.choose('vagabundo', 'Eh, amigo... ¿Unas monedas para un viejo? La noche es larga.',
        ['Darle $5', 'Seguir andando']);
      if (pick === 0) {
        save.vagabond = 'gave';
        save.money -= 5;
        this.refresh();
        await this.dialog.say(
          ['vagabundo', 'No lo olvidaré. Desde la acera se oye todo, ¿sabes? Un día te será útil.'],
          ['vagabundo', 'De momento, gratis: el de la tienda sale corriendo a la mínima. Ten las piernas listas.'],
        );
      } else {
        save.vagabond = 'refused';
        await this.dialog.say(['vagabundo', 'Ya... Todos tienen prisa hasta que necesitan algo.']);
      }
    });
  }

  private meetMerchant() {
    return this.cutscene(async () => {
      await this.dialog.say(
        ['comerciante', '¡Marco! Iba a llamaros, lo juro. Ha sido un mes malísimo, con esos robots nadie sale de noche...'],
      );
      const pick = await this.dialog.choose('marco', 'Cincuenta dólares. Esta noche.',
        ['«Sería una pena que se quemara el local.»', 'Remangarse la camisa']);
      if (pick === 0) {
        save.method = 'peace';
        await this.dialog.say(
          ['comerciante', 'No, no... Espera. Aquí está. Está todo, cuéntalo si quieres.'],
          ['marco', 'No hace falta. Buenas noches.'],
        );
        this.collect();
      } else {
        save.method = 'violence';
        await this.dialog.say(['comerciante', '¡Ni hablar! ¡Socorro!']);
        this.startChase();
      }
    });
  }

  private startChase() {
    this.chase = true;
    this.merchant.setFlipX(false).play('merchant-run');
  }

  private collect() {
    save.paid = true;
    this.earn(20);
    this.toast('Deuda cobrada. Tu parte: $20');
  }

  private catchMerchant() {
    this.chase = false;
    audio.hit();
    this.cameras.main.shake(120, 0.006);
    this.merchant.stop().setFrame(HURT);
    void this.cutscene(async () => {
      await this.wait(350);
      await this.dialog.say(
        ['comerciante', '¡Basta, basta! ¡Toma! Llévatelo todo, pero déjame en paz.'],
        ['marco', 'La próxima vez, no corras.'],
      );
      this.collect();
    });
  }

  private lostMerchant() {
    this.chase = false;
    void this.cutscene(async () => {
      this.toast('Se ha escapado');
      this.cameras.main.fadeOut(500);
      await this.wait(900);
      this.marco.setPosition(MERCHANT - 55, FLOOR).setVelocity(0, 0).setFlipX(false);
      this.merchant.setPosition(MERCHANT, FLOOR);
      this.cameras.main.fadeIn(400);
      await this.wait(500);
      this.startChase();
    });
  }

  private finale() {
    this.ended = true;
    return this.cutscene(async () => {
      const kos = save.downed.length;
      await this.dialog.say(
        ['andre', save.method === 'violence'
          ? 'Se ha oído el grito desde aquí. Tienes fuerza, y ahora todo el barrio lo sabe.'
          : 'Ni un ruido. Has cobrado con cuatro palabras. Eso es control, y no lo tiene cualquiera.'],
        ['andre', kos === THUGS.length ? 'Y no has dejado un robot en pie en todo el callejón. Los de arriba lo van a notar.'
          : kos ? 'He visto chatarra echando humo por el camino. Bien resuelto.'
            : 'Y sin tocar ni un robot por el camino. Listo.'],
        ['marco', '¿Y ahora qué?'],
        ['andre', 'Ahora subes al coche. En esta casa se empieza cobrando deudas, pero nadie llega arriba solo con eso.'],
      );
      this.summary();
    });
  }

  private summary() {
    const line = (label: string, value: string) => label.padEnd(16, '.') + ' ' + value;
    const text = [
      'MORGANA STEEL', 'Robots & Gangsters', 'Nivel 1 completado', '',
      line('Puntos', String(save.score)),
      line('Dinero', `$${save.money}`),
      line('Billetes', `${save.bills.length} de ${BILLS.length}`),
      line('Robots', `${save.downed.length} de ${THUGS.length}`),
      line('Comerciante', save.method === 'violence' ? 'por la fuerza' : 'por las palabras'),
      line('Vagabundo', save.vagabond === 'gave' ? 'te debe una' : save.vagabond ? 'no le ayudaste' : 'ni lo viste'),
      '', this.isTouch ? 'Toca para jugar otra vez' : 'Espacio: jugar otra vez',
    ].join('\n');
    this.add.rectangle(0, 0, W, H, 0x07050d, 0.86).setOrigin(0).setScrollFactor(0).setDepth(40);
    this.add.text(W / 2, H / 2, text, { fontFamily: 'monospace', fontSize: '9px', color: '#eeeaf4', lineSpacing: 1 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(41);
    this.time.delayedCall(500, () => {
      const again = () => { save = fresh(); this.scene.restart(); };
      this.input.once('pointerdown', again);
      this.replay = again;
    });
  }
  private replay?: () => void;

  private toast(text: string) {
    const t = this.add.text(W / 2, 44, text, {
      fontFamily: 'monospace', fontSize: '10px', color: '#ffd34f', backgroundColor: '#0d0817', padding: { x: 6, y: 3 },
    }).setOrigin(0.5).setScrollFactor(0).setDepth(25);
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 500, onComplete: () => t.destroy() });
  }

  // ---------- Combate ----------

  /** Golpes seguidos sin recibir daño: x2 al tercero, x3 al sexto, x4 al noveno. */
  private multiplier() {
    if (!(this.registry.get('combos') ?? COMBOS)) return 1;
    return Math.min(4, 1 + Math.floor(this.combo / 3));
  }

  private addCombo(time: number) {
    this.combo++;
    this.comboUntil = time + 2500;
    const n = this.multiplier();
    this.comboText.setText(n > 1 ? `x${n}` : '');
  }

  private endCombo() {
    this.combo = 0;
    this.comboText.setText('');
  }

  private punch(time: number) {
    if (time < this.punchReady) return;
    this.punchReady = time + 300;
    // En el aire es una patada: mismo golpe, se ve un poco más.
    this.punchUntil = time + (this.airborne ? 240 : 150);
    this.striking = true;
    audio.swing();
  }

  /** El golpe sigue activo mientras dura el gesto, hasta que alcanza a alguien. */
  private strike(time: number) {
    if (!this.striking) return;
    if (time >= this.punchUntil) { this.striking = false; return; }
    const facing = this.marco.flipX ? -1 : 1;
    const target = this.thugs.find(t => {
      const d = (t.x - this.marco.x) * facing;
      return !t.down && d > -4 && d < 30 && Math.abs(t.y - this.marco.y) < 22;
    });
    if (!target) return;
    this.striking = false;
    audio.clang();
    this.cameras.main.shake(60, 0.003);
    const hitY = Phaser.Math.Clamp(this.marco.y - 3, target.y - 12, target.y + 6);
    this.sparks.explode(12, target.x - facing * 5, hitY);
    this.addCombo(time);
    const times = this.multiplier();
    this.award(HIT_POINTS * times, target.x, target.y - 22);
    if (target.hurt(this.marco.x, time)) {
      this.time.delayedCall(300, () => {
        audio.wreck();
        this.sparks.explode(16, target.x, FLOOR + 8);
        this.smoke(target.x, FLOOR + 6);
        this.award(WRECK_POINTS * times, target.x, FLOOR - 6, true);
      });
      save.downed.push(target.id);
      this.earn(5);
    }
  }

  private struck(from: number, time: number) {
    if (time < this.safeUntil || this.scripted) return;
    this.hp--;
    this.endCombo();
    this.safeUntil = time + 1000;
    this.staggerUntil = time + 220;
    this.marco.setVelocity((Math.sign(this.marco.x - from) || 1) * 110, -90);
    this.cameras.main.shake(100, 0.006);
    audio.hit();
    this.refresh();
    if (this.hp > 0) return;
    void this.cutscene(async () => {
      this.toast('Te han tumbado');
      this.cameras.main.fadeOut(600);
      await this.wait(1100);
      this.hp = MAX_HP;
      this.refresh();
      this.marco.setPosition(CHECKPOINTS[save.checkpoint], FLOOR).setVelocity(0, 0);
      this.thugs.forEach(t => t.reset());
      this.cameras.main.fadeIn(400);
    });
  }

  // ---------- Bucle ----------

  /** Une teclado, mando y pantalla táctil. */
  private readInput() {
    const k = this.keys, pad = this.input.gamepad?.getPad(0), t = this.touch;
    const sx = pad?.leftStick.x ?? 0, sy = pad?.leftStick.y ?? 0;
    const now = { a: !!pad?.A, x: !!pad?.X, y: !!pad?.Y, up: !!pad?.up || sy < -0.5, down: !!pad?.down || sy > 0.5 };
    const was = this.pad;
    this.pad = now;
    const tapped = (...codes: string[]) => codes.some(c => this.taps.has(c));
    const up = tapped('ArrowUp', 'KeyW'), space = tapped('Space'), enter = tapped('Enter');
    if (now.a || now.x) audio.startAudio();
    const input = {
      dir: (k.RIGHT.isDown || k.D.isDown || sx > 0.25 || pad?.right || t.right ? 1 : 0)
        - (k.LEFT.isDown || k.A.isDown || sx < -0.25 || pad?.left || t.left ? 1 : 0),
      // En pantalla táctil Marco va siempre corriendo.
      run: k.SHIFT.isDown || (pad?.R2 ?? 0) > 0.3 || t.left || t.right,
      jump: up || space || t.jump || (now.a && !was.a),
      jumpHeld: k.SPACE.isDown || k.UP.isDown || k.W.isDown || now.a || this.touchJumpHeld,
      punch: tapped('KeyJ', 'KeyX') || t.punch || (now.x && !was.x),
      use: tapped('KeyE') || t.use || (now.y && !was.y),
      confirm: space || enter || (now.a && !was.a),
      up: up || (now.up && !was.up),
      down: tapped('ArrowDown', 'KeyS') || (now.down && !was.down),
    };
    t.jump = t.punch = t.use = false;
    this.taps.clear();
    return input;
  }

  update(time: number, delta: number) {
    const input = this.readInput();
    const m = this.marco, body = m.body as Phaser.Physics.Arcade.Body;
    this.lifts.forEach(l => l.update(time));
    const riding = !this.rising && time - this.rideAt < 60 ? this.ride : undefined;
    const onGround = body.blocked.down || body.touching.down || !!riding;
    // Al bajar, Marco acompaña a la plataforma en vez de ir dando saltitos.
    if (riding && riding.velocity > 0) m.setVelocityY(riding.velocity + 8);

    if (this.dialog.active) {
      if (input.up) this.dialog.move(-1);
      if (input.down) this.dialog.move(1);
      if (input.confirm) this.dialog.confirm();
    } else if (this.replay && input.confirm) {
      const again = this.replay;
      this.replay = undefined;
      again();
      return;
    }
    this.showHint();

    if (this.scripted) {
      m.setVelocityX(0).setAlpha(1);
      this.thugs.forEach(t => t.halt());
      if (onGround) m.play('marco-idle', true);
      this.airborne = !onGround;
      return;
    }

    this.thugs.forEach(t => t.think(time, m, from => this.struck(from, time)));
    m.setAlpha(time < this.safeUntil && Math.floor(time / 70) % 2 ? 0.35 : 1);

    this.wet = onGround && PUDDLES.some(x => Math.abs(x - m.x) < 22);
    if (input.jump) this.jumpAsked = time;
    if (onGround) this.lastGround = time;
    if (input.use && this.canUse()) this.lifts[1].use(time);
    if (this.combo && time > this.comboUntil) this.endCombo();
    if (input.punch) this.punch(time);
    this.strike(time);

    if (time > this.staggerUntil) {
      const speed = (input.run ? SPRINT : WALK) * (this.wet ? 0.6 : 1) * (time < this.punchUntil && onGround ? 0.3 : 1);
      m.setVelocityX(input.dir * speed);
      if (input.dir) m.setFlipX(input.dir < 0);
      // Margen de tolerancia para que el salto responda bien.
      if (time - this.jumpAsked < 110 && time - this.lastGround < 90) {
        m.setVelocityY(input.run && input.dir ? -JUMP_RUN : -JUMP_WALK);
        this.rising = true;
        this.jumpAsked = this.lastGround = -1000;
        audio.jump();
      }
    }

    if (body.velocity.y >= 0) this.rising = false;
    if (this.rising && !input.jumpHeld) {
      m.setVelocityY(Math.max(body.velocity.y, -JUMP_CUT));
      this.rising = false;
    }

    if (onGround && this.airborne) audio.land();
    this.airborne = !onGround;
    if (time < this.staggerUntil) { m.stop(); m.setFrame(HURT); }
    else if (time < this.punchUntil) { m.stop(); m.setFrame(onGround ? PUNCH : KICK); }
    else if (!onGround) { m.stop(); m.setFrame(body.velocity.y < 0 ? JUMP : FALL); }
    else {
      m.play(input.dir ? 'marco-run' : 'marco-idle', true);
      m.anims.timeScale = input.dir && !input.run ? 0.7 : 1;
    }

    this.story(delta, onGround);
  }

  private story(delta: number, onGround: boolean) {
    const x = this.marco.x;
    CHECKPOINTS.forEach((c, i) => { if (x > c && i > save.checkpoint) save.checkpoint = i; });

    if (!save.vagabond && onGround && Math.abs(x - VAGABOND + 14) < 10) void this.vagabond();
    else if (!save.method && x > MERCHANT - 48) void this.meetMerchant();
    // Partida recuperada a mitad de la persecución.
    else if (save.method === 'violence' && !save.paid && !this.chase && x > MERCHANT - 48) this.startChase();
    else if (save.paid && !this.ended && x > ANDRE - 40) void this.finale();

    if (this.chase) {
      this.merchant.x += 0.092 * delta;
      if (Math.abs(this.merchant.x - x) < 16 && this.marco.y > FLOOR - 26) this.catchMerchant();
      else if (this.merchant.x > ESCAPE) this.lostMerchant();
    }
  }
}

const game = new Phaser.Game({
  type: Phaser.AUTO,
  width: W,
  height: H,
  pixelArt: true,
  backgroundColor: '#07050d',
  input: { gamepad: true },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { gravity: { x: 0, y: GRAVITY } } },
  scene: Level,
});
// Para las pruebas automáticas.
(window as any).game = game;
