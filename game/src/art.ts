import Phaser from 'phaser';

// Todo el arte del juego se dibuja aquí: no hay ningún archivo de imagen.
export const W = 384, H = 216, WORLD = 1600, GROUND = 188;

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

// ---------- Marco ----------

export const FRAME_W = 24, FRAME_H = 36;
export const IDLE = [0, 1], RUN = [2, 3, 4, 5, 6, 7, 8, 9], JUMP = 10, FALL = 11;

interface Pose {
  bob: number;
  /** Desplazamiento de cada pie (x) y cuánto se levanta (y). */
  legs: [[number, number], [number, number]];
  arm: number;
}

function leg(c: Ctx, ox: number, hipY: number, dx: number, lift: number, color: string) {
  const footY = FRAME_H - 2 - lift;
  const steps = footY - hipY;
  for (let i = 0; i < steps; i++) box(c, color, ox + 10 + (dx * i) / steps, hipY + i, 3, 1);
  box(c, '#120c12', ox + 10 + dx, footY, 5, 2);
}

function marco(c: Ctx, ox: number, p: Pose) {
  const y = p.bob;
  box(c, '#b9b4c9', ox + 10 - p.arm, 14 + y, 3, 8);          // brazo trasero
  box(c, '#9a6a55', ox + 10 - p.arm, 22 + y, 3, 2);
  leg(c, ox, 23 + y, p.legs[1][0], p.legs[1][1], '#1d1a2b');
  box(c, '#eeeaf4', ox + 8, 13 + y, 8, 10);                    // camisa blanca
  box(c, '#c8c2da', ox + 8, 13 + y, 2, 10);
  box(c, '#3a2430', ox + 11, 13 + y, 1, 10);                   // tirante
  box(c, '#120c12', ox + 8, 22 + y, 8, 2);                     // cinturón
  leg(c, ox, 23 + y, p.legs[0][0], p.legs[0][1], '#2e2942');
  box(c, '#d49a7a', ox + 9, 7 + y, 7, 6);                      // cabeza
  box(c, '#9a6a55', ox + 9, 11 + y, 7, 2);                     // barba de dos días
  box(c, '#120c12', ox + 14, 9 + y, 1, 1);                     // ojo
  box(c, '#241b2e', ox + 8, 4 + y, 8, 3);                      // sombrero
  box(c, '#7a1f3d', ox + 8, 6 + y, 8, 1);
  box(c, '#241b2e', ox + 6, 7 + y, 13, 1);
  box(c, '#ff4fa3', ox + 8, 4 + y, 1, 3);                      // luz de contorno
  box(c, '#dcd7ea', ox + 11 + p.arm, 14 + y, 3, 8);            // brazo delantero
  box(c, '#d49a7a', ox + 11 + p.arm, 22 + y, 3, 2);
}

function marcoPoses(): Pose[] {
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
  ];
}

// ---------- Ciudad ----------

function skyline(c: Ctx, width: number, seed: number, base: string, window: string, minH: number, maxH: number) {
  const r = seeded(seed);
  for (let x = 0; x < width; ) {
    const w = 28 + Math.floor(r() * 46), h = minH + Math.floor(r() * (maxH - minH)), top = GROUND - h;
    box(c, base, x, top, w, H - top);
    box(c, 'rgba(255,255,255,0.07)', x, top, w, 1);
    box(c, 'rgba(0,0,0,0.25)', x + w - 4, top, 4, H - top);
    if (r() > 0.6) { box(c, base, x + 6, top - 9, 9, 7); box(c, base, x + 10, top - 16, 1, 7); }
    for (let wy = top + 7; wy < GROUND - 14; wy += 11)
      for (let wx = x + 5; wx < x + w - 8; wx += 9)
        box(c, r() > 0.87 ? window : 'rgba(0,0,0,0.35)', wx, wy, 4, 6);
    x += w + Math.floor(r() * 5);
  }
}

export function createTextures(scene: Phaser.Scene) {
  const poses = marcoPoses();
  const sheet = texture(scene, 'marco', FRAME_W * poses.length, FRAME_H, c =>
    poses.forEach((p, i) => marco(c, i * FRAME_W, p)));
  poses.forEach((_, i) => sheet.add(i, 0, i * FRAME_W, 0, FRAME_W, FRAME_H));

  texture(scene, 'sky', W, H, c => {
    const g = c.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#0a0718'); g.addColorStop(1, '#3b1846');
    c.fillStyle = g; c.fillRect(0, 0, W, H);
  });
  texture(scene, 'far', WORLD, H, c => skyline(c, WORLD, 7, '#231639', '#6b5a8e', 70, 140));
  texture(scene, 'mid', WORLD, H, c => skyline(c, WORLD, 41, '#331b4a', '#c98a5a', 45, 110));
  texture(scene, 'near', WORLD, H, c => skyline(c, WORLD, 113, '#1b1030', '#e6b566', 30, 84));

  texture(scene, 'street', WORLD, H - GROUND, c => {
    const r = seeded(5);
    box(c, '#2b2338', 0, 0, WORLD, H - GROUND);
    box(c, '#6d5c85', 0, 0, WORLD, 1);
    for (let x = 0; x < WORLD; x += 24) box(c, '#191322', x, 1, 1, 9);
    box(c, '#100c18', 0, 10, WORLD, H - GROUND - 10);
    for (let i = 0; i < 900; i++) box(c, '#3d3350', r() * WORLD, 2 + r() * 26, 2, 1);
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
  texture(scene, 'drop', 1, 7, c => box(c, 'rgba(180,200,255,0.55)', 0, 0, 1, 7));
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
