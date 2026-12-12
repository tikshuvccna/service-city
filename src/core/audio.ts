/** Sound: generated music loops (one style per island) and synthesized effects. No files needed. */
let ctx: AudioContext | null = null;
let master: GainNode, musicBus: GainNode, sfxBus: GainNode;
const vol = { music: 0.5, sfx: 0.8 };

export function audioInit() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new AudioContext();
  master = ctx.createGain(); master.gain.value = 0.9; master.connect(ctx.destination);
  const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(master);
  musicBus = ctx.createGain(); musicBus.gain.value = vol.music * 0.55; musicBus.connect(comp);
  sfxBus = ctx.createGain(); sfxBus.gain.value = vol.sfx; sfxBus.connect(comp);
  try { const s = JSON.parse(localStorage.getItem('sc.vol') || 'null'); if (s) { setVolume('music', s.music); setVolume('sfx', s.sfx); } } catch { /* */ }
}
export function getVolume() { return { ...vol }; }
export function setVolume(k: 'music' | 'sfx', v: number) {
  vol[k] = v;
  if (ctx) { if (k === 'music') musicBus.gain.value = v * 0.55; else sfxBus.gain.value = v; }
  localStorage.setItem('sc.vol', JSON.stringify(vol));
}

function tone(freq: number, t: number, dur: number, type: OscillatorType, gain: number, bus: AudioNode, slide = 0, attack = 0.005) {
  if (!ctx) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + attack);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(bus);
  o.start(t); o.stop(t + dur + 0.05);
}
let noiseBuf: AudioBuffer | null = null;
function noise(t: number, dur: number, gain: number, bus: AudioNode, hp = 800, lp = 8000) {
  if (!ctx) return;
  if (!noiseBuf) { noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate); const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
  const s = ctx.createBufferSource(); s.buffer = noiseBuf;
  const f1 = ctx.createBiquadFilter(); f1.type = 'highpass'; f1.frequency.value = hp;
  const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = lp;
  const g = ctx.createGain(); g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  s.connect(f1); f1.connect(f2); f2.connect(g); g.connect(bus);
  s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
}

export type Sfx = 'pick' | 'drop' | 'throw' | 'land' | 'ok' | 'bad' | 'star' | 'tick' | 'pop' | 'bell' | 'dash' | 'bump' | 'click' | 'open' | 'win' | 'lose' | 'stamp' | 'whoosh' | 'beat' | 'coin' | 'splash' | 'alarm';
export function sfx(name: Sfx, pitch = 1) {
  if (!ctx) return;
  const t = ctx.currentTime, b = sfxBus;
  switch (name) {
    case 'pick': tone(520 * pitch, t, 0.09, 'triangle', 0.25, b, 1.5); break;
    case 'drop': tone(300 * pitch, t, 0.1, 'triangle', 0.25, b, 0.6); break;
    case 'throw': noise(t, 0.18, 0.2, b, 1200, 5000); tone(400, t, 0.15, 'sine', 0.12, b, 2); break;
    case 'land': noise(t, 0.08, 0.25, b, 200, 1500); break;
    case 'ok': tone(660 * pitch, t, 0.1, 'triangle', 0.3, b); tone(990 * pitch, t + 0.08, 0.16, 'triangle', 0.3, b); break;
    case 'bad': tone(220, t, 0.22, 'square', 0.12, b, 0.7); tone(180, t + 0.12, 0.25, 'square', 0.1, b, 0.7); break;
    case 'star': [784, 988, 1175, 1568].forEach((f, i) => tone(f, t + i * 0.07, 0.25, 'triangle', 0.22, b)); break;
    case 'tick': tone(1400, t, 0.04, 'square', 0.06, b); break;
    case 'pop': tone(900 * pitch, t, 0.06, 'sine', 0.3, b, 0.4); break;
    case 'bell': tone(1320, t, 0.5, 'sine', 0.25, b); tone(1980, t, 0.4, 'sine', 0.1, b); break;
    case 'dash': noise(t, 0.15, 0.18, b, 600, 3000); break;
    case 'bump': tone(140, t, 0.12, 'sine', 0.4, b, 0.5); break;
    case 'click': tone(1000, t, 0.03, 'square', 0.08, b); break;
    case 'open': [523, 659, 784].forEach((f, i) => tone(f, t + i * 0.06, 0.2, 'triangle', 0.2, b)); break;
    case 'win': [523, 659, 784, 1047, 784, 1047].forEach((f, i) => tone(f, t + i * 0.11, 0.3, 'triangle', 0.25, b)); break;
    case 'lose': [392, 349, 311, 262].forEach((f, i) => tone(f, t + i * 0.16, 0.3, 'triangle', 0.2, b)); break;
    case 'stamp': noise(t, 0.06, 0.35, b, 100, 900); tone(160, t, 0.08, 'sine', 0.35, b, 0.6); break;
    case 'whoosh': noise(t, 0.4, 0.15, b, 300, 2500); break;
    case 'beat': tone(880 * pitch, t, 0.07, 'sine', 0.2, b); break;
    case 'coin': tone(1320, t, 0.06, 'square', 0.1, b); tone(1760, t + 0.06, 0.12, 'square', 0.1, b); break;
    case 'splash': noise(t, 0.5, 0.25, b, 200, 2000); break;
    case 'alarm': [880, 660, 880, 660].forEach((f, i) => tone(f, t + i * 0.15, 0.14, 'square', 0.1, b)); break;
  }
}

// ---------------------------------------------------------------- music
export interface MusicStyle { bpm: number; root: number; scale: number[]; prog: number[]; lead: OscillatorType; bass: OscillatorType; swing?: number; drums: 'soft' | 'pop' | 'march' | 'none'; seed: number }
export const STYLES: Record<string, MusicStyle> = {
  menu: { bpm: 96, root: 60, scale: [0, 2, 4, 7, 9], prog: [0, 5, 3, 4], lead: 'triangle', bass: 'sine', drums: 'soft', seed: 1 },
  map: { bpm: 104, root: 62, scale: [0, 2, 4, 7, 9], prog: [0, 3, 4, 3], lead: 'triangle', bass: 'triangle', drums: 'soft', seed: 2 },
  lesson: { bpm: 84, root: 57, scale: [0, 2, 3, 7, 9], prog: [0, 3, 5, 4], lead: 'sine', bass: 'sine', drums: 'none', seed: 3 },
  harbor: { bpm: 124, root: 60, scale: [0, 2, 4, 5, 7, 9], prog: [0, 4, 5, 3], lead: 'square', bass: 'triangle', drums: 'pop', seed: 11 },
  bridge: { bpm: 112, root: 62, scale: [0, 2, 4, 7, 9], prog: [0, 0, 3, 4], lead: 'triangle', bass: 'sine', drums: 'march', seed: 12 },
  rail: { bpm: 132, root: 64, scale: [0, 2, 3, 5, 7, 10], prog: [0, 5, 3, 4], lead: 'square', bass: 'triangle', drums: 'pop', seed: 13 },
  stage: { bpm: 120, root: 57, scale: [0, 3, 5, 7, 10], prog: [0, 3, 5, 3], lead: 'sawtooth', bass: 'square', drums: 'pop', seed: 14 },
  library: { bpm: 100, root: 59, scale: [0, 2, 3, 7, 8], prog: [0, 5, 3, 4], lead: 'triangle', bass: 'sine', swing: 0.15, drums: 'soft', seed: 15 },
  avenue: { bpm: 118, root: 61, scale: [0, 2, 4, 7, 11], prog: [0, 3, 4, 0], lead: 'square', bass: 'triangle', drums: 'pop', seed: 16 },
  tower: { bpm: 108, root: 55, scale: [0, 2, 4, 5, 7], prog: [0, 3, 4, 4], lead: 'triangle', bass: 'square', drums: 'march', seed: 17 },
  post: { bpm: 126, root: 63, scale: [0, 2, 4, 7, 9], prog: [0, 5, 3, 4], lead: 'triangle', bass: 'triangle', swing: 0.2, drums: 'pop', seed: 18 },
  cable: { bpm: 110, root: 60, scale: [0, 2, 4, 7, 9, 11], prog: [0, 4, 3, 4], lead: 'sine', bass: 'triangle', drums: 'soft', seed: 19 },
  machine: { bpm: 116, root: 58, scale: [0, 2, 3, 5, 7, 10], prog: [0, 3, 0, 4], lead: 'square', bass: 'sawtooth', drums: 'march', seed: 20 },
  final: { bpm: 138, root: 57, scale: [0, 2, 3, 5, 7, 8, 10], prog: [0, 5, 3, 4], lead: 'sawtooth', bass: 'square', drums: 'pop', seed: 21 },
};

let cur: { name: string; timer: number; step: number; next: number; style: MusicStyle; melody: number[]; rush: number } | null = null;
const midi = (n: number) => 440 * Math.pow(2, (n - 69) / 12);
function rng(seed: number) { let s = seed * 9301 + 49297; return () => { s = (s * 9301 + 49297) % 233280; return s / 233280; }; }

export function playMusic(name: string) {
  if (!ctx) return;
  if (cur?.name === name) return;
  stopMusic();
  const style = STYLES[name] ?? STYLES.menu;
  const r = rng(style.seed);
  const melody: number[] = [];
  for (let i = 0; i < 32; i++) melody.push(r() < 0.3 ? -1 : Math.floor(r() * style.scale.length * 1.6));
  cur = { name, timer: 0, step: 0, next: ctx.currentTime + 0.1, style, melody, rush: 1 };
  cur.timer = window.setInterval(schedule, 50);
}
export function musicRush(on: boolean) { if (cur) cur.rush = on ? 1.18 : 1; }
export function stopMusic() { if (cur) { clearInterval(cur.timer); cur = null; } }

function schedule() {
  if (!ctx || !cur) return;
  const st = cur.style;
  const spb = 60 / (st.bpm * cur.rush) / 2; // eighth notes
  while (cur.next < ctx.currentTime + 0.25) {
    const i = cur.step, t = cur.next + (i % 2 ? (st.swing ?? 0) * spb : 0);
    const bar = Math.floor(i / 8) % st.prog.length;
    const chordRoot = st.root + st.scale[st.prog[bar] % st.scale.length] + (st.prog[bar] >= st.scale.length ? 12 : 0);
    const mb = musicBus;
    // bass
    if (i % 4 === 0) tone(midi(chordRoot - 24), t, spb * 1.8, st.bass, 0.22, mb);
    if (i % 4 === 2 && st.drums !== 'none') tone(midi(chordRoot - 17), t, spb * 0.9, st.bass, 0.12, mb);
    // pad chord every bar
    if (i % 8 === 0) [0, 4, 7].forEach((iv) => tone(midi(chordRoot + iv), t, spb * 7.5, 'sine', 0.045, mb, 0, 0.2));
    // melody
    const m = cur.melody[i % 32];
    if (m >= 0) {
      const deg = m % st.scale.length, oct = Math.floor(m / st.scale.length);
      tone(midi(st.root + 12 + st.scale[deg] + oct * 12), t, spb * 0.9, st.lead, st.lead === 'sawtooth' || st.lead === 'square' ? 0.045 : 0.09, mb);
    }
    // drums
    if (st.drums !== 'none') {
      if (i % 4 === 0) tone(110, t, 0.12, 'sine', st.drums === 'soft' ? 0.25 : 0.45, mb, 0.4);
      if (i % 4 === 2 && st.drums !== 'soft') noise(t, 0.09, 0.14, mb, 1500, 7000);
      if (st.drums === 'pop' || st.drums === 'march') noise(t, 0.03, 0.05, mb, 6000, 12000);
      if (st.drums === 'march' && i % 8 === 7) noise(t, 0.05, 0.1, mb, 1000, 5000);
    }
    cur.step++;
    cur.next += spb;
  }
}
