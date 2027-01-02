// Bells and background sounds, made with the Web Audio API so the app works
// before any sound files are added. Real recordings can replace these later:
// put loops in public/sounds/ and swap the generators below.

import type { BellId, SoundId } from './settings';

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let bgStop: (() => void) | null = null;
let bgId: SoundId | null = null;

function ac(): AudioContext {
  if (!ctx) {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

export function unlock(): void { ac(); }

export function setVolume(v: number): void {
  ac();
  master!.gain.setTargetAtTime(Math.max(0, Math.min(1, v)), ctx!.currentTime, 0.1);
}

function noiseBuffer(c: AudioContext, kind: 'white' | 'brown'): AudioBuffer {
  const len = c.sampleRate * 4;
  const buf = c.createBuffer(1, len, c.sampleRate);
  const d = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const w = Math.random() * 2 - 1;
    if (kind === 'white') d[i] = w;
    else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
  }
  return buf;
}

function loopNoise(c: AudioContext, kind: 'white' | 'brown'): AudioBufferSourceNode {
  const s = c.createBufferSource();
  s.buffer = noiseBuffer(c, kind);
  s.loop = true;
  return s;
}

function lfo(c: AudioContext, target: AudioParam, rate: number, depth: number): OscillatorNode {
  const o = c.createOscillator();
  const g = c.createGain();
  o.frequency.value = rate;
  g.gain.value = depth;
  o.connect(g).connect(target);
  o.start();
  return o;
}

function chirp(c: AudioContext, out: AudioNode, when: number, level = 0.08): void {
  const notes = 2 + Math.floor(Math.random() * 4);
  const base = 2600 + Math.random() * 1800;
  for (let i = 0; i < notes; i++) {
    const t = when + i * (0.09 + Math.random() * 0.06);
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = 'sine';
    o.frequency.setValueAtTime(base * (1 + Math.random() * 0.15), t);
    o.frequency.exponentialRampToValueAtTime(base * (0.7 + Math.random() * 0.6), t + 0.08);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(level, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.09);
    o.connect(g).connect(out);
    o.start(t); o.stop(t + 0.12);
  }
}

export function playBackground(id: SoundId, fadeIn = 0.8): void {
  previewing = false; window.clearTimeout(previewTimer);
  if (id === bgId && bgStop) return;
  stopBackground();
  bgId = id;
  if (id === 'silence') return;
  const c = ac();
  const out = c.createGain();
  out.gain.value = 0;
  out.connect(master!);
  out.gain.setTargetAtTime(1, c.currentTime, fadeIn); // gentle fade in
  const nodes: (AudioScheduledSourceNode)[] = [];
  let timer: number | undefined;

  if (id === 'ocean') {
    const n = loopNoise(c, 'brown');
    const f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600;
    const g = c.createGain(); g.gain.value = 0.35;
    nodes.push(n, lfo(c, g.gain, 0.11, 0.25), lfo(c, f.frequency, 0.11, 350));
    n.connect(f).connect(g).connect(out); n.start();
  } else if (id === 'wind' || id === 'forest' || id === 'birdsong') {
    const n = loopNoise(c, id === 'forest' ? 'brown' : 'white');
    const f = c.createBiquadFilter();
    f.type = id === 'wind' ? 'bandpass' : 'lowpass';
    f.frequency.value = id === 'wind' ? 450 : 700;
    f.Q.value = 0.7;
    const g = c.createGain(); g.gain.value = id === 'birdsong' ? 0.025 : id === 'wind' ? 0.12 : 0.28;
    nodes.push(n, lfo(c, f.frequency, 0.05, id === 'wind' ? 250 : 150), lfo(c, g.gain, 0.07, g.gain.value * 0.5));
    n.connect(f).connect(g).connect(out); n.start();
    if (id === 'birdsong' || id === 'forest') {
      const schedule = () => {
        chirp(c, out, c.currentTime + 0.05, id === 'forest' ? 0.03 : 0.07);
        timer = window.setTimeout(schedule, (id === 'forest' ? 4000 : 1200) + Math.random() * 3500);
      };
      timer = window.setTimeout(schedule, 600);
    }
  }

  bgStop = () => {
    window.clearTimeout(timer);
    const t = c.currentTime;
    out.gain.cancelScheduledValues(t);
    out.gain.setTargetAtTime(0, t, 0.4);
    window.setTimeout(() => { nodes.forEach(n => { try { n.stop(); } catch { /* already stopped */ } }); out.disconnect(); }, 2000);
  };
}

// ---------- short previews while choosing in settings ----------
let previewTimer: number | undefined;
let previewing = false;
/** Play a few seconds of a sound so its character and volume can be heard. Repeated calls keep it going. */
export function preview(id: SoundId, ms = 3000): void {
  if (bgStop && !previewing) return; // a session's sound is already playing
  window.clearTimeout(previewTimer);
  if (id === 'silence') { if (previewing) stopBackground(); previewing = false; return; }
  if (bgId !== id || !bgStop) playBackground(id, 0.15);
  previewing = true;
  previewTimer = window.setTimeout(() => { if (previewing) { stopBackground(); previewing = false; } }, ms);
}

export function stopBackground(): void {
  previewing = false; window.clearTimeout(previewTimer);
  bgStop?.();
  bgStop = null;
  bgId = null;
}

export function ringBell(id: BellId): void {
  if (id === 'none') return;
  const c = ac();
  const t = c.currentTime + 0.02;
  if (id === 'birdsong') { for (let i = 0; i < 3; i++) chirp(c, master!, t + i * 0.45, 0.12); return; }
  const partials = id === 'bowl'
    ? [[220, 0.5, 9], [221.6, 0.3, 9], [596, 0.18, 6], [1180, 0.08, 4], [1960, 0.04, 2.5]]
    : [[880, 0.3, 3.5], [1318, 0.18, 2.5], [2210, 0.08, 1.6], [3520, 0.03, 1]];
  for (const [freq, amp, decay] of partials) {
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(amp * 0.5, t + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    o.connect(g).connect(master!);
    o.start(t); o.stop(t + decay + 0.1);
  }
}
