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
export const toggleMute = () => { if (ctx) master.gain.value = master.gain.value ? 0 : 1; };
