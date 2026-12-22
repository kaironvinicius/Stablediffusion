import Phaser from 'phaser';

// Todo el arte del juego se dibuja aquí: no hay ningún archivo de imagen.
/** Lo que ve la cámara. Más pequeño = más zoom. */
export const W = 304, H = 171;
/** Tamaño del mundo. */
export const WORLD = 3840, WORLD_H = 216, GROUND = 188;

type Ctx = CanvasRenderingContext2D;

const box = (c: Ctx, color: string, x: number, y: number, w: number, h: number) => {
  c.fillStyle = color;
  c.fillRect(Math.round(x), Math.round(y), w, h);
};

/** Aleatorio con semilla: la ciudad es siempre la misma. */
const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

function texture(scene: Phaser.Scene, key: string, w: number, h: number, draw: (c: Ctx) => void) {
  const t = scene.textures.createCanvas(key, w, h)!;
  draw(t.getContext());
  t.refresh();
  return t;
}

// ---------- Personajes ----------

export const FRAME_W = 32, FRAME_H = 36;
export const IDLE = [0, 1], RUN = [2, 3, 4, 5, 6, 7, 8, 9];
export const JUMP = 10, FALL = 11, WINDUP = 12, PUNCH = 13, HURT = 14, KICK = 15;

interface Pose {
  bob: number;
  /** Desplazamiento de cada pie (x) y cuánto se levanta (y). */
  legs: [[number, number], [number, number]];
  arm: number;
  /** Puño: recogido (-1), estirado (1) o brazo normal (0). */
  fist?: -1 | 0 | 1;
  lean?: number;
  /** Patada: la pierna delantera va estirada en horizontal. */
  kick?: boolean;
}

interface Look {
  skin: string; shade: string;
  top: string; topShade: string; topLight: string;
  legs: string; legsBack: string;
  rim: string;
  hat?: { color: string; band: string; brim: boolean };
  hair?: string;
  beard?: string;
  suspenders?: string;
  apron?: string;
  tie?: string;
  /** Largo del abrigo por debajo de la cintura. */
  coat?: number;
  belly?: boolean;
  /** Cabeza de chapa, con ojo encendido y rejilla en la boca. */
  robot?: boolean;
}

const LOOKS: Record<string, Look> = {
  marco: {
    skin: '#d49a7a', shade: '#9a6a55', top: '#eeeaf4', topShade: '#c8c2da', topLight: '#dcd7ea',
    legs: '#2e2942', legsBack: '#1d1a2b', rim: '#ff4fa3', suspenders: '#3a2430',
    hat: { color: '#241b2e', band: '#7a1f3d', brim: true },
  },
  thug: {
    skin: '#a9b9c9', shade: '#66788c', top: '#7d2438', topShade: '#54172a', topLight: '#96324a',
    legs: '#5c6b7d', legsBack: '#3b4653', rim: '#ff9a5a', robot: true, hat: { color: '#4a4238', band: '#5e5446', brim: false },
  },
  andre: {
    skin: '#a8755a', shade: '#754d3c', top: '#4b5470', topShade: '#343b52', topLight: '#5d678a',
    legs: '#1d1a2b', legsBack: '#141220', rim: '#4fe3ff', tie: '#c23a4e', coat: 7,
    hat: { color: '#343b52', band: '#151a2a', brim: true },
  },
  vagabond: {
    skin: '#b98a70', shade: '#8a8078', top: '#5c5a3e', topShade: '#403f2b', topLight: '#6d6a4a',
    legs: '#3a332c', legsBack: '#2a251f', rim: '#ffd08a', beard: '#9a948c', coat: 6,
    hat: { color: '#4b3b34', band: '#4b3b34', brim: false },
  },
  merchant: {
    skin: '#e0ad8c', shade: '#b07f66', top: '#8fa3b5', topShade: '#6b7f92', topLight: '#a5b8c9',
    legs: '#3b3240', legsBack: '#2a2430', rim: '#ffd34f', hair: '#4a3328', apron: '#e6dcc4', belly: true,
  },
};

function leg(c: Ctx, ox: number, hipY: number, dx: number, lift: number, color: string) {
  const footY = FRAME_H - 2 - lift;
  const steps = footY - hipY;
  for (let i = 0; i < steps; i++) box(c, color, ox + 10 + (dx * i) / steps, hipY + i, 3, 1);
  box(c, '#120c12', ox + 10 + dx, footY, 5, 2);
}

function person(c: Ctx, frameX: number, p: Pose, k: Look) {
  const ox = frameX + 4, y = p.bob, x = ox + (p.lean ?? 0);
  box(c, k.topShade, x + 10 - p.arm, 14 + y, 3, 8);            // brazo trasero
  box(c, k.shade, x + 10 - p.arm, 22 + y, 3, 2);
  leg(c, ox, 23 + y, p.legs[1][0], p.legs[1][1], k.legsBack);
  if (p.kick) {
    // Más clara que en reposo: la patada tiene que leerse sobre el fondo oscuro.
    box(c, '#5b5482', x + 11, 20 + y, 12, 5);
    box(c, '#8a82b8', x + 11, 20 + y, 12, 1);
    box(c, '#a5623f', x + 22, 17 + y, 4, 8);
  } else leg(c, ox, 23 + y, p.legs[0][0], p.legs[0][1], k.legs);
  box(c, k.top, x + 8, 13 + y, 8, 10);
  if (k.belly) box(c, k.top, x + 15, 16 + y, 3, 7);
  box(c, k.topShade, x + 8, 13 + y, 2, 10);
  if (k.suspenders) box(c, k.suspenders, x + 11, 13 + y, 1, 10);
  if (k.tie) { box(c, '#e8e4ee', x + 13, 13 + y, 3, 3); box(c, k.tie, x + 14, 14 + y, 1, 5); }
  if (k.coat) { box(c, k.top, x + 7, 23 + y, 9, k.coat); box(c, k.topShade, x + 7, 23 + y, 2, k.coat); }
  else box(c, '#120c12', x + 8, 22 + y, 8, 2);
  if (k.apron) box(c, k.apron, x + 12, 16 + y, 6, 11);
  box(c, k.skin, x + 9, 7 + y, 7, 6);                          // cabeza
  box(c, k.beard ?? k.shade, x + 9, 11 + y, 7, k.beard ? 4 : 2);
  box(c, '#120c12', x + 14, 9 + y, 1, 1);
  if (k.robot) {
    box(c, '#e6eef6', x + 10, 8 + y, 1, 3);                    // brillo de la chapa
    box(c, '#2a1216', x + 12, 8 + y, 4, 2);
    box(c, '#ff4a3a', x + 13, 8 + y, 2, 2);                    // ojo
    for (const i of [10, 12, 14]) box(c, '#2f3a47', x + i, 11 + y, 1, 2);
    box(c, '#66788c', x + 11, 13 + y, 3, 1);                   // cuello
    box(c, '#a9b9c9', x + 12, 15 + y, 3, 4);                   // placa del pecho
    box(c, '#4fe3ff', x + 13, 16 + y, 1, 1);
  }
  if (k.hair) { box(c, k.hair, x + 8, 7 + y, 2, 4); box(c, k.skin, x + 9, 6 + y, 6, 1); }
  if (k.hat) {
    const h = k.hat;
    box(c, h.color, x + 8, (h.brim ? 4 : 5) + y, 8, 3);
    box(c, h.band, x + 8, 6 + y, 8, 1);
    box(c, h.color, x + (h.brim ? 6 : 8), 7 + y, h.brim ? 13 : 10, 1);
    box(c, k.rim, x + 8, 5 + y, 1, 2);
  }
  box(c, k.rim, x + 8, 14 + y, 1, 4);                          // luz de contorno
  if (p.fist === 1) {
    box(c, k.topLight, x + 13, 14 + y, 9, 3);
    box(c, k.skin, x + 22, 13 + y, 4, 4);
  } else if (p.fist === -1) {
    box(c, k.topLight, x + 5, 14 + y, 7, 3);
    box(c, k.skin, x + 3, 13 + y, 4, 4);
  } else {
    box(c, k.topLight, x + 11 + p.arm, 14 + y, 3, 8);          // brazo delantero
    box(c, k.skin, x + 11 + p.arm, 22 + y, 3, 2);
  }
}

function poses(): Pose[] {
  const idle: Pose[] = [0, 1].map(bob => ({ bob, legs: [[1, 0], [-2, 0]], arm: 0 }));
  const run: Pose[] = RUN.map((_, i) => {
    const a = (i / RUN.length) * Math.PI * 2;
    const foot = (phase: number): [number, number] => [
      Math.round(Math.sin(phase) * 5),
      Math.round(Math.max(0, Math.cos(phase)) * 4),
    ];
    return { bob: Math.round(Math.abs(Math.sin(a))) - 1, legs: [foot(a), foot(a + Math.PI)], arm: -Math.round(Math.sin(a) * 3) };
  });
  return [
    ...idle,
    ...run,
    { bob: -1, legs: [[3, 6], [-3, 3]], arm: 3 },
    { bob: 0, legs: [[4, 2], [-4, 1]], arm: -3 },
    { bob: 1, legs: [[3, 0], [-4, 0]], arm: 0, fist: -1, lean: -1 },
    { bob: 0, legs: [[5, 0], [-5, 0]], arm: -2, fist: 1, lean: 2 },
    { bob: 1, legs: [[3, 0], [-2, 0]], arm: -4, lean: -3 },
    { bob: 0, legs: [[0, 0], [-3, 5]], arm: -4, lean: -2, kick: true },
  ];
}

// ---------- Ciudad ----------

function skyline(c: Ctx, width: number, seed: number, base: string, window: string, minH: number, maxH: number) {
  const r = seeded(seed);
  for (let x = 0; x < width; ) {
    const w = 28 + Math.floor(r() * 46), h = minH + Math.floor(r() * (maxH - minH)), top = GROUND - h;
    box(c, base, x, top, w, WORLD_H - top);
    box(c, 'rgba(255,255,255,0.07)', x, top, w, 1);
    box(c, 'rgba(0,0,0,0.25)', x + w - 4, top, 4, WORLD_H - top);
    if (r() > 0.6) { box(c, base, x + 6, top - 9, 9, 7); box(c, base, x + 10, top - 16, 1, 7); }
    for (let wy = top + 7; wy < GROUND - 14; wy += 11)
      for (let wx = x + 5; wx < x + w - 8; wx += 9)
        box(c, r() > 0.87 ? window : 'rgba(0,0,0,0.35)', wx, wy, 4, 6);
    x += w + Math.floor(r() * 5);
  }
}

export function createTextures(scene: Phaser.Scene) {
  const frames = poses();
  for (const [name, look] of Object.entries(LOOKS)) {
    const sheet = texture(scene, name, FRAME_W * frames.length, FRAME_H, c =>
      frames.forEach((p, i) => person(c, i * FRAME_W, p, look)));
    frames.forEach((_, i) => sheet.add(i, 0, i * FRAME_W, 0, FRAME_W, FRAME_H));
  }

  texture(scene, 'sky', W, H, c => {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0718'); g.addColorStop(1, '#3b1846');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  });
  texture(scene, 'far', WORLD, WORLD_H, c => skyline(c, WORLD, 7, '#231639', '#6b5a8e', 70, 140));
  texture(scene, 'mid', WORLD, WORLD_H, c => skyline(c, WORLD, 41, '#331b4a', '#c98a5a', 45, 110));
  texture(scene, 'near', WORLD, WORLD_H, c => skyline(c, WORLD, 113, '#1b1030', '#e6b566', 30, 84));

  texture(scene, 'street', WORLD, WORLD_H - GROUND, c => {
    const r = seeded(5);
    box(c, '#2b2338', 0, 0, WORLD, WORLD_H - GROUND);
    box(c, '#6d5c85', 0, 0, WORLD, 1);
    for (let x = 0; x < WORLD; x += 24) box(c, '#191322', x, 1, 1, 9);
    box(c, '#100c18', 0, 10, WORLD, WORLD_H - GROUND - 10);
    for (let i = 0; i < 2200; i++) box(c, '#3d3350', r() * WORLD, 2 + r() * 26, 2, 1);
  });

  texture(scene, 'crate', 20, 18, c => {
    box(c, '#4a2e28', 0, 0, 20, 18); box(c, '#7b4d38', 1, 1, 18, 16);
    for (let i = 2; i < 16; i++) box(c, '#4a2e28', i + 1, i, 2, 1);
    box(c, '#b87a55', 1, 1, 18, 1);
  });
  texture(scene, 'barrel', 14, 20, c => {
    box(c, '#2c4650', 1, 0, 12, 20); box(c, '#416674', 3, 0, 4, 20);
    for (const y of [2, 9, 16]) box(c, '#8a93a8', 0, y, 14, 2);
  });
  texture(scene, 'ledge', 64, 8, c => {
    box(c, '#8a7d9e', 0, 0, 64, 2); box(c, '#3d3350', 0, 2, 64, 2);
    for (let x = 2; x < 64; x += 8) box(c, '#3d3350', x, 4, 2, 4);
  });
  texture(scene, 'lamp', 14, 78, c => {
    box(c, '#0d0a14', 6, 6, 2, 72); box(c, '#0d0a14', 3, 74, 8, 4);
    box(c, '#0d0a14', 1, 2, 12, 4); box(c, '#ffe7b0', 3, 6, 8, 3);
  });
  texture(scene, 'bricks', 48, 32, c => {
    box(c, '#1a1026', 0, 0, 48, 32);
    const r = seeded(9);
    for (let row = 0; row < 4; row++)
      for (let i = -1; i < 4; i++)
        box(c, r() > 0.8 ? '#352240' : '#2a1a36', i * 16 + (row % 2) * 8 + 1, row * 8 + 1, 15, 7);
  });
  texture(scene, 'shop', 120, 74, c => {
    box(c, '#2a1c22', 0, 0, 120, 74); box(c, '#4a3230', 2, 2, 116, 12);
    for (let i = 0; i < 12; i++) box(c, i % 2 ? '#8c2f3f' : '#d8cdb8', i * 10, 16, 10, 7);
    box(c, '#e0a850', 8, 28, 62, 30); box(c, '#a86f3a', 8, 48, 62, 10);
    for (let i = 0; i < 6; i++) { box(c, '#5a3524', 12 + i * 10, 41, 6, 7); box(c, '#7f9a5a', 13 + i * 10, 38, 4, 3); }
    box(c, '#2a1c22', 38, 28, 2, 30);
    box(c, '#150d14', 82, 28, 24, 46); box(c, '#5a3524', 84, 30, 20, 44); box(c, '#e0a850', 87, 34, 14, 14);
    box(c, '#d8b45a', 100, 54, 2, 2);
  });
  texture(scene, 'car', 92, 34, c => {
    box(c, '#1b2236', 4, 14, 84, 12); box(c, '#1b2236', 22, 3, 40, 12); box(c, '#1b2236', 26, 1, 32, 3);
    box(c, '#4f6a8a', 26, 5, 15, 8); box(c, '#4f6a8a', 44, 5, 14, 8);
    box(c, '#39466a', 4, 14, 84, 1); box(c, '#8a93a8', 2, 23, 88, 2);
    box(c, '#ffe7b0', 1, 16, 4, 4); box(c, '#d23b4a', 86, 16, 3, 4);
    for (const x of [12, 66]) {
      box(c, '#0b0910', x, 20, 14, 14); box(c, '#0b0910', x - 1, 22, 16, 10); box(c, '#8a93a8', x + 4, 24, 6, 6);
    }
  });
  texture(scene, 'trash', 16, 16, c => {
    box(c, '#4d5560', 2, 3, 12, 13); box(c, '#6c7683', 4, 3, 2, 13); box(c, '#8a93a8', 1, 1, 14, 3); box(c, '#8a93a8', 6, 0, 4, 1);
  });
  texture(scene, 'puddle', 44, 4, c => {
    box(c, '#4a5688', 4, 0, 36, 4); box(c, '#4a5688', 0, 1, 44, 2); box(c, '#93a4dc', 8, 1, 16, 1); box(c, '#ff4fa3', 28, 2, 8, 1);
  });
  texture(scene, 'bill', 11, 7, c => {
    box(c, '#2d6b45', 0, 0, 11, 7); box(c, '#8fd69a', 1, 1, 9, 5); box(c, '#2d6b45', 4, 2, 3, 3);
  });
  texture(scene, 'heart', 7, 6, c => {
    box(c, '#ffffff', 1, 0, 2, 1); box(c, '#ffffff', 4, 0, 2, 1); box(c, '#ffffff', 0, 1, 7, 2);
    box(c, '#ffffff', 1, 3, 5, 1); box(c, '#ffffff', 2, 4, 3, 1); box(c, '#ffffff', 3, 5, 1, 1);
  });
  texture(scene, 'drop', 1, 7, c => box(c, 'rgba(180,200,255,0.55)', 0, 0, 1, 7));
  texture(scene, 'pallet', 48, 6, c => {
    box(c, '#d8a03a', 0, 0, 48, 6);
    for (let x = 0; x < 48; x += 8) box(c, '#2a1c22', x, 2, 4, 3);
    box(c, '#ffe27a', 0, 0, 48, 1);
  });
  texture(scene, 'lattice', 10, 10, c => {
    box(c, '#a87a2c', 0, 0, 10, 1); box(c, '#a87a2c', 0, 9, 10, 1);
    box(c, '#a87a2c', 0, 0, 1, 10); box(c, '#a87a2c', 9, 0, 1, 10);
    for (let i = 1; i < 9; i++) box(c, '#7a5820', i, i, 1, 1);
  });
  texture(scene, 'truck', 56, 38, c => {
    box(c, '#7a5820', 2, 18, 52, 12); box(c, '#d8a03a', 2, 18, 52, 2);
    box(c, '#a87a2c', 2, 4, 18, 16); box(c, '#4f6a8a', 5, 7, 9, 7);
    box(c, '#4a4238', 24, 6, 20, 13); box(c, '#8a93a8', 30, 8, 6, 6);
    for (const x of [6, 24, 40]) { box(c, '#0b0910', x, 26, 11, 12); box(c, '#8a93a8', x + 3, 30, 5, 5); }
  });
  texture(scene, 'panel', 14, 26, c => {
    box(c, '#4d5560', 5, 12, 4, 14); box(c, '#6c7683', 0, 0, 14, 14); box(c, '#0d0817', 2, 2, 10, 6);
    box(c, '#ff4a3a', 3, 10, 3, 3); box(c, '#d8cdb8', 9, 9, 2, 4);
  });
  texture(scene, 'wall', 22, 110, c => {
    box(c, '#7b6c92', 0, 0, 22, 110);
    for (let row = 0; row < 14; row++)
      for (let i = -1; i < 2; i++) box(c, '#594a70', i * 12 + (row % 2) * 6 + 1, row * 8 + 7, 11, 7);
    box(c, '#d8a03a', 0, 0, 22, 6);
    for (let x = 0; x < 22; x += 8) box(c, '#2a1c22', x, 1, 4, 4);
  });
  texture(scene, 'fullscreen', 11, 9, c => {
    for (const [x, y] of [[0, 0], [8, 0], [0, 8], [8, 8]]) box(c, '#eeeaf4', x, y, 3, 1);
    for (const [x, y] of [[0, 0], [10, 0], [0, 6], [10, 6]]) box(c, '#eeeaf4', x, y, 1, 3);
  });
  texture(scene, 'spark', 2, 2, c => box(c, '#ffffff', 0, 0, 2, 2));
  texture(scene, 'smoke', 20, 14, c => {
    const puff = (color: string, up: number) => {
      box(c, color, 3, 6 - up, 14, 6);
      box(c, color, 1, 8 - up, 18, 3);
      box(c, color, 6, 3 - up, 8, 4);
      box(c, color, 5, 11 - up, 10, 2);
    };
    puff('#6f6a80', 0);
    puff('#b9b4c9', 1);
    box(c, '#e4e0ee', 7, 3, 5, 1);
    box(c, '#e4e0ee', 4, 6, 3, 1);
  });
  texture(scene, 'splash', 2, 1, c => box(c, '#b4c8ff', 0, 0, 2, 1));
  texture(scene, 'glow', 96, 96, c => {
    const g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
    g.addColorStop(0, 'rgba(255,255,255,0.55)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 96, 96);
  });
  texture(scene, 'vignette', W, H, c => {
    const g = c.createRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.62);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.7)');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  });
}
