import Phaser from 'phaser';
import { W } from './art';
import * as audio from './audio';

const NAMES: Record<string, string> = {
  marco: '#ff8fc4', andre: '#4fe3ff', vagabundo: '#ffd08a', comerciante: '#ffd34f', matón: '#ff9a5a',
};
const FONT = { fontFamily: 'monospace', fontSize: '9px', color: '#eeeaf4' };
const TOP = 22; // arriba, para no tapar a los personajes

/** Caja de diálogo. `say` y `choose` esperan a que el jugador responda. */
export class Dialog {
  active = false;
  private parts: Phaser.GameObjects.GameObject[] = [];
  private options: Phaser.GameObjects.Text[] = [];
  private labels: string[] = [];
  private selected = 0;
  private shownAt = 0;
  private done?: (choice: number) => void;

  constructor(private scene: Phaser.Scene) {
    scene.input.on('pointerdown', () => { if (this.active && !this.options.length) this.confirm(); });
  }

  async say(...lines: [who: string, text: string][]) {
    for (const [who, text] of lines) await this.open(who, text, []);
  }

  choose(who: string, text: string, options: string[]) {
    return this.open(who, text, options);
  }

  private open(who: string, text: string, labels: string[]): Promise<number> {
    const s = this.scene;
    this.active = true;
    this.labels = labels;
    this.selected = 0;
    this.shownAt = s.time.now;
    audio.talk();
    const fix = <T extends Phaser.GameObjects.Text | Phaser.GameObjects.Rectangle>(o: T, depth: number) => {
      o.setScrollFactor(0).setDepth(depth);
      this.parts.push(o);
      return o;
    };
    fix(s.add.text(14, TOP + 4, who.toUpperCase(), { ...FONT, fontStyle: 'bold', color: NAMES[who] ?? '#ffffff' }), 31);
    const body = fix(s.add.text(14, TOP + 16, text, { ...FONT, wordWrap: { width: W - 30 } }), 31);
    // La caja crece con el texto y las opciones.
    const optionsY = 20 + body.height;
    const height = Math.max(50, optionsY + 13 * labels.length + 3);
    fix(s.add.rectangle(6, TOP, W - 12, height, 0x0d0817, 0.94).setOrigin(0).setStrokeStyle(1, 0x6d5c85), 30);
    this.options = labels.map((_, i) =>
      fix(s.add.text(14, TOP + optionsY + 13 * i, '', FONT), 31)
        .setInteractive()
        .on('pointerdown', () => { this.selected = i; this.confirm(); }));
    if (!labels.length) fix(s.add.text(W - 20, TOP + height - 12, '▼', { ...FONT, fontSize: '8px', color: '#b9b4c9' }), 31);
    this.paint();
    return new Promise(resolve => { this.done = resolve; });
  }

  private paint() {
    this.options.forEach((o, i) => {
      const on = i === this.selected;
      o.setText((on ? '▶ ' : '  ') + this.labels[i]).setColor(on ? '#ff8fc4' : '#b9b4c9');
    });
  }

  move(step: number) {
    if (!this.options.length) return;
    this.selected = Phaser.Math.Wrap(this.selected + step, 0, this.options.length);
    this.paint();
  }

  confirm() {
    // Evita saltarse una frase con la misma pulsación que cerró la anterior.
    if (!this.active || this.scene.time.now - this.shownAt < 180) return;
    this.parts.forEach(p => p.destroy());
    this.parts = [];
    this.options = [];
    this.active = false;
    this.done?.(this.selected);
  }
}
