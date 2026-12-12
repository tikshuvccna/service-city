/**
 * The ruler teaches inside the level: short lines, hands-on tasks on the real map, and check questions that every
 * human player answers on their own controls (4 answers = 4 directions). Also runs the ruler's challenge (quiz).
 */
import * as THREE from 'three';
import { figure, type Figure, PLAYER_COLORS, PLAYER_SHAPES } from '../core/art';
import { readPad, mouse, pressedCode, type DeviceId } from '../core/input';
import { sfx } from '../core/audio';
import { el, overlay, onFrame, bidi, esc } from '../ui/dom';
import type { Shift, Seat } from './shift';

export interface Q { q: string; a: string[]; c: number; e?: string }
export interface RulerInfo { model: string; name: string; title: string; color: string }

const DIRS = ['up', 'right', 'down', 'left'] as const;
const ARROW = { up: '▲', right: '▶', down: '▼', left: '◀' };

export class Tutor {
  fig: Figure | null = null;
  talking = 0;
  box: HTMLElement | null = null;
  arrow: HTMLElement | null = null;
  pointAt: (() => THREE.Vector3 | null) | null = null;
  private unhook: () => void;
  skipAll = false;
  checks = { right: new Map<number, number>(), asked: 0 };

  constructor(public G: Shift, public ruler: RulerInfo) {
    this.unhook = onFrame((dt) => this.frame(dt));
  }
  humans(): Seat[] { return this.G.seats.filter((s) => s.dev !== 'bot'); }

  place(x: number, z: number, faceDeg = 90) {
    this.fig = figure(this.ruler.model, this.ruler.color, '#fff4e0');
    this.fig.root.position.set(x, 0, z);
    this.fig.root.rotation.y = THREE.MathUtils.degToRad(faceDeg);
    this.G.scene.add(this.fig.root);
    if (!this.G.solidAt(x, z, 0)) this.G.walls.push({ x, z, w: 0.8, d: 0.8 });
  }
  private frame(dt: number) {
    if (this.fig) {
      const r = this.fig.rig, t = performance.now() / 1000;
      const k = this.talking > 0 ? 1 : 0.25;
      r.parts.Body.position.y = r.rest.Body.y + Math.abs(Math.sin(t * 5)) * 0.04 * k;
      r.parts.Head.rotation.z = Math.sin(t * 3) * 0.12 * k;
      r.parts.ArmR.rotation.x = this.talking > 0 ? 1.6 + Math.sin(t * 7) * 0.5 : Math.sin(t * 2) * 0.1;
      r.parts.ArmR.rotation.z = this.talking > 0 ? 0.3 : 0;
      this.talking -= dt;
    }
    if (this.arrow && this.pointAt) {
      const p = this.pointAt();
      if (p) { const s = this.G.screenOf(p.clone().setY(p.y + 1.6)); this.arrow.style.display = 'block'; this.arrow.style.transform = `translate(${s.x}px, ${s.y}px) translate(-50%,-100%)`; }
      else this.arrow.style.display = 'none';
    }
  }
  /** any human pressed confirm (grab), Space/Enter, or clicked */
  private confirmPressed(): boolean {
    if (this.G.opts.auto && Math.random() < 0.03) return true;
    if (pressedCode('Space') || pressedCode('Enter') || pressedCode('NumpadEnter')) return true;
    for (const s of this.humans()) {
      if (s.dev === 'mouse') { if (mouse.lDown) return true; continue; }
      const p = readPad(s.dev as DeviceId);
      if (p.grabDown) return true;
    }
    return false;
  }

  /** The ruler says a line; waits for any player to continue. */
  say(text: string, opts: { auto?: number } = {}): Promise<void> {
    this.talking = 1e9;
    sfx('click');
    return new Promise((res) => {
      this.showBox(text, opts.auto ? '' : 'המשך ⏎');
      let t = 0;
      const off = onFrame((dt) => {
        t += dt;
        if ((opts.auto && t > opts.auto) || (t > 0.45 && (this.confirmPressed() || this.skipAll))) {
          off(); this.talking = 0.3; this.hideBox(); res();
        }
      });
      this.box!.onclick = () => { if (t > 0.3) { t = 1e9; off(); this.talking = 0.3; this.hideBox(); res(); } };
    });
  }
  /** A hands-on task: the shift runs; resolves when done() is true. */
  task(text: string, done: () => boolean, point?: () => THREE.Vector3 | null): Promise<void> {
    this.talking = 1.5;
    this.showBox('👉 ' + text, '', true);
    this.pointAt = point ?? null;
    if (point) { this.arrow = el('div', 'tut-arrow', '⬇'); overlay().append(this.arrow); }
    return new Promise((res) => {
      const off = onFrame(() => {
        if (done() || this.skipAll) {
          off(); sfx('ok');
          this.pointAt = null; this.arrow?.remove(); this.arrow = null;
          this.hideBox(); res();
        }
      });
    });
  }
  private showBox(text: string, btn: string, task = false) {
    this.hideBox();
    this.box = el('div', 'tut-box' + (task ? ' task' : ''));
    this.box.innerHTML = `<div class="tut-name" style="background:${this.ruler.color}">${esc(this.ruler.name)} <small>${esc(this.ruler.title)}</small></div><div class="tut-text">${bidi(text)}</div>${btn ? `<div class="tut-next">${btn}</div>` : ''}`;
    overlay().append(this.box);
  }
  private hideBox() { this.box?.remove(); this.box = null; }

  /** One question: every human answers on their own controls. Returns correct flags by seat idx. */
  ask(q: Q, opts: { title?: string; time?: number; count?: boolean } = {}): Promise<Map<number, boolean>> {
    const G = this.G;
    G.paused = true;
    const humans = this.humans();
    const order = shuffle([0, 1, 2, 3].slice(0, q.a.length));
    const ui = el('div', 'ask');
    const opt = order.map((ai, k) => `<button class="ans d-${DIRS[k]}" data-k="${k}"><span class="key">${ARROW[DIRS[k]]}</span>${bidi(esc(q.a[ai]))}<span class="who"></span></button>`).join('');
    ui.innerHTML = `<div class="ask-card"><div class="ask-title">${esc(opts.title ?? 'שאלת בדיקה')} · ${esc(this.ruler.name)}</div><div class="ask-q">${bidi(esc(q.q))}</div><div class="ask-grid">${opt}</div><div class="ask-players"></div><div class="ask-time"><i></i></div><div class="ask-exp"></div></div>`;
    overlay().append(ui);
    const chosen = new Map<number, number>();
    const playersEl = ui.querySelector('.ask-players')!;
    const drawPlayers = (reveal: boolean) => {
      playersEl.innerHTML = humans.map((s) => {
        const c = chosen.get(s.idx);
        const right = c !== undefined && order[c] === q.c;
        const st = c === undefined ? (reveal ? 'לא ענה' : 'חושב…') : reveal ? (right ? '✔' : '✖') : 'ענה ✓';
        return `<span class="pchip ${reveal ? (right ? 'right' : 'wrong') : c !== undefined ? 'done' : ''}" style="--c:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]} ${esc(s.name)} · ${st}</span>`;
      }).join('');
    };
    drawPlayers(false);
    const limit = opts.time ?? 30;
    let t = 0, revealed = false, after = 0, clicked = false;
    sfx('bell');
    return new Promise((res) => {
      const choose = (idx: number, k: number) => { if (revealed || chosen.has(idx)) return; chosen.set(idx, k); sfx('click'); drawPlayers(false); };
      ui.querySelectorAll<HTMLButtonElement>('.ans').forEach((b) => b.addEventListener('click', () => {
        const m = humans.find((s) => s.dev === 'mouse') ?? (humans.length === 1 ? humans[0] : null);
        if (m) choose(m.idx, +b.dataset.k!);
      }));
      const off = onFrame((dt) => {
        t += dt;
        if (!revealed) {
          for (const s of humans) {
            if (s.dev === 'mouse') continue;
            const p = readPad(s.dev as DeviceId);
            if (p.nav) choose(s.idx, DIRS.indexOf(p.nav));
            if (this.G.opts.auto && t > 0.8) choose(s.idx, Math.random() < 0.85 ? order.indexOf(q.c) : 0);
          }
          (ui.querySelector('.ask-time i') as HTMLElement).style.width = Math.max(0, 1 - t / limit) * 100 + '%';
          if (humans.every((s) => chosen.has(s.idx)) || t > limit || this.skipAll) {
            revealed = true;
            const ci = order.indexOf(q.c);
            ui.querySelectorAll('.ans').forEach((b, k) => b.classList.add(k === ci ? 'correct' : 'dim'));
            humans.forEach((s) => { const c = chosen.get(s.idx); if (c !== undefined) ui.querySelector(`.ans[data-k="${c}"] .who`)!.innerHTML += `<i style="background:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]}</i>`; });
            drawPlayers(true);
            const allRight = humans.every((s) => order[chosen.get(s.idx) ?? -1] === q.c);
            sfx(allRight ? 'ok' : 'bad');
            ui.querySelector('.ask-exp')!.innerHTML = (q.e ? bidi(esc(q.e)) : '') + '<div class="tut-next">המשך ⏎</div>';
            this.talking = 1.2;
          }
        } else {
          after += dt;
          if (after > 0.8 && (this.confirmPressed() || this.skipAll || clicked)) {
            off(); ui.remove(); G.paused = false;
            const out = new Map<number, boolean>();
            for (const s of humans) out.set(s.idx, order[chosen.get(s.idx) ?? -1] === q.c);
            if (opts.count !== false) { this.checks.asked++; for (const [i, ok] of out) if (ok) this.checks.right.set(i, (this.checks.right.get(i) ?? 0) + 1); }
            res(out);
          }
        }
      });
      ui.addEventListener('click', (e) => { if (revealed && after > 0.5 && !(e.target as HTMLElement).closest('.ans')) { clicked = true; } });
    });
  }

  dispose() { this.unhook(); this.hideBox(); this.arrow?.remove(); }
}

export function shuffle<T>(a: T[]): T[] { const b = [...a]; for (let i = b.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [b[i], b[j]] = [b[j], b[i]]; } return b; }
