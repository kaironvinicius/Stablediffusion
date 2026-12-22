// Todo el sonido se sintetiza: no hay ningún archivo de audio.
let ctx: AudioContext | undefined;
let master: GainNode;
let noise: AudioBuffer;

function burst(freq: number, type: BiquadFilterType, volume: number, seconds: number) {
  if (!ctx) return;
  const src = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  src.buffer = noise;
  filter.type = type;
  filter.frequency.value = freq;
  gain.gain.setValueAtTime(volume, ctx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + seconds);
  src.connect(filter).connect(gain).connect(master);
  src.start(0, Math.random(), seconds);
}

function tone(freq: number, volume: number, seconds: number, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay, osc = ctx.createOscillator(), gain = ctx.createGain();
  osc.type = 'square';
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(volume, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + seconds);
}

/** Los navegadores solo permiten sonido tras una pulsación del jugador. */
export function startAudio() {
  if (ctx) { void ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain();
  master.connect(ctx.destination);
  noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const rain = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
  rain.buffer = noise;
  rain.loop = true;
  filter.type = 'lowpass';
  filter.frequency.value = 2200;
  gain.gain.value = 0.07;
  rain.connect(filter).connect(gain).connect(master);
  rain.start();
}

export const step = () => burst(500, 'lowpass', 0.25, 0.07);
export const jump = () => burst(1400, 'bandpass', 0.2, 0.12);
export const land = () => burst(300, 'lowpass', 0.5, 0.14);
export const hit = () => { burst(900, 'lowpass', 0.7, 0.1); burst(160, 'lowpass', 0.9, 0.16); };
export const lever = () => { burst(1500, 'bandpass', 0.5, 0.08); tone(520, 0.04, 0.12, 0.08); };
export const motor = () => { tone(70, 0.05, 0.5); tone(92, 0.04, 0.6, 0.1); };
export const clang = () => { burst(3200, 'bandpass', 0.6, 0.12); tone(1240, 0.05, 0.14); tone(1870, 0.03, 0.2); };
export const wreck = () => { burst(420, 'lowpass', 0.9, 0.4); tone(180, 0.06, 0.3); };
export const swing = () => burst(2200, 'bandpass', 0.12, 0.09);
export const splash = () => burst(1800, 'highpass', 0.08, 0.1);
export const talk = () => tone(220 + Math.random() * 60, 0.03, 0.04);
export const coin = () => { tone(880, 0.05, 0.08); tone(1320, 0.05, 0.16, 0.07); };
export const toggleMute = () => { if (ctx) master.gain.value = master.gain.value ? 0 : 1; };
