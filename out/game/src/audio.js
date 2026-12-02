// WebAudio synth SFX — no audio files, no network. Every sound is a tiny oscillator/noise
// envelope built on first user gesture (browsers block audio before that).
let ctx = null;
let master = null;

function ensure() {
  if (ctx) return true;
  if (typeof window === 'undefined') return false;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
  } catch {
    return false;
  }
  return true;
}

export function unlockAudio() {
  if (ensure() && ctx.state === 'suspended') ctx.resume().catch(() => {});
}

function tone(freqFrom, freqTo, dur, type, vol, delay = 0) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freqFrom, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqTo), t0 + dur);
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(gain);
  gain.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

function noise(dur, vol, filterFreq, delay = 0) {
  if (!ensure()) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = filterFreq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(vol, t0);
  gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  src.connect(filter);
  filter.connect(gain);
  gain.connect(master);
  src.start(t0);
}

export const sfx = {
  pickup(risky) {
    tone(risky ? 660 : 520, risky ? 990 : 780, 0.09, 'sine', 0.5);
    if (risky) tone(990, 1320, 0.08, 'sine', 0.35, 0.05);
  },
  graze(mult) {
    tone(880 * mult, 880 * mult * 1.5, 0.12, 'triangle', 0.4);
  },
  dash() {
    noise(0.18, 0.5, 1800);
  },
  hit() {
    tone(220, 55, 0.25, 'sawtooth', 0.7);
    noise(0.2, 0.5, 300);
  },
  death() {
    tone(330, 40, 0.7, 'sawtooth', 0.6);
    tone(165, 30, 0.9, 'square', 0.3, 0.1);
  },
  wave() {
    tone(392, 392, 0.12, 'square', 0.3);
    tone(523, 523, 0.16, 'square', 0.3, 0.12);
  },
  boss() {
    tone(110, 55, 0.5, 'sawtooth', 0.6);
    tone(165, 82, 0.5, 'square', 0.3, 0.15);
  },
  cashin() {
    tone(523, 523, 0.08, 'triangle', 0.5);
    tone(659, 659, 0.08, 'triangle', 0.5, 0.07);
    tone(784, 1046, 0.2, 'triangle', 0.5, 0.14);
    noise(0.3, 0.4, 1200, 0.05);
  },
  bossDown() {
    tone(440, 110, 0.5, 'sawtooth', 0.6);
    noise(0.5, 0.6, 500);
    tone(880, 1320, 0.25, 'triangle', 0.4, 0.2);
  },
  start() {
    tone(262, 523, 0.14, 'triangle', 0.4);
    tone(523, 784, 0.14, 'triangle', 0.4, 0.1);
  },
};
