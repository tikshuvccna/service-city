/**
 * Input for up to 4 local players. Every device produces the same Pad, so the game never knows where input comes from.
 * Keyboards are read by physical key (e.code), so a Hebrew layout works. Browsers cannot tell two keyboards apart:
 * every player needs a different key set, even on a second keyboard.
 * Devices: kbA (WASD), kbB (arrows), kbC (IJKL), kbD (numpad), mouse, gp0..gp3 (Gamepad API, standard mapping).
 */
export type DeviceId = 'kbA' | 'kbB' | 'kbC' | 'kbD' | 'mouse' | 'gp0' | 'gp1' | 'gp2' | 'gp3' | 'touch';

export interface Pad {
  mx: number; mz: number;            // move, -1..1 (screen space: +x right, +z down/toward camera)
  grab: boolean; grabDown: boolean; grabUp: boolean;
  work: boolean; workDown: boolean;
  dash: boolean; dashDown: boolean;
  nav: 'up' | 'down' | 'left' | 'right' | null;   // one press, for menus and answers
  pause: boolean;
  /** mouse player only: the point on the floor to walk to / aim at (set by the game from the cursor ray) */
  target: { x: number; z: number } | null;
  throwAt: { x: number; z: number } | null;
  stop: boolean;
}

export interface KeySet { up: string[]; down: string[]; left: string[]; right: string[]; grab: string[]; work: string[]; dash: string[] }
export const KEYSETS: Record<'kbA' | 'kbB' | 'kbC' | 'kbD', KeySet> = {
  kbA: { up: ['KeyW'], down: ['KeyS'], left: ['KeyA'], right: ['KeyD'], grab: ['KeyE'], work: ['KeyR'], dash: ['KeyQ'] },
  kbB: { up: ['ArrowUp'], down: ['ArrowDown'], left: ['ArrowLeft'], right: ['ArrowRight'], grab: ['Period', 'Enter'], work: ['Comma'], dash: ['Slash'] },
  kbC: { up: ['KeyI'], down: ['KeyK'], left: ['KeyJ'], right: ['KeyL'], grab: ['KeyO'], work: ['KeyP'], dash: ['KeyU'] },
  kbD: { up: ['Numpad8'], down: ['Numpad5', 'Numpad2'], left: ['Numpad4'], right: ['Numpad6'], grab: ['Numpad9'], work: ['NumpadAdd'], dash: ['Numpad7'] },
};
export const KEYLABEL: Record<string, string> = {
  kbA: 'W A S D · E תפוס · R עבודה · Q דאש',
  kbB: 'חיצים · . תפוס · , עבודה · / דאש',
  kbC: 'I J K L · O תפוס · P עבודה · U דאש',
  kbD: 'מקשי מספרים 8 4 5 6 · 9 תפוס · + עבודה · 7 דאש',
  mouse: 'עכבר: שמאלי הליכה · ימני תפוס/זרוק · החזקת ימני עבודה · אמצעי דאש',
  gp0: 'בקר: סטיק · A תפוס · X עבודה · B דאש', gp1: 'בקר: סטיק · A תפוס · X עבודה · B דאש',
  gp2: 'בקר: סטיק · A תפוס · X עבודה · B דאש', gp3: 'בקר: סטיק · A תפוס · X עבודה · B דאש',
  touch: 'מגע',
};

const down = new Set<string>();
const pressedThisFrame = new Set<string>();
const releasedThisFrame = new Set<string>();
const BLOCK = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'Slash', 'Quote', 'Enter']);
let typing = () => { const a = document.activeElement; return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT'); };

window.addEventListener('keydown', (e) => {
  if (typing()) return;
  if (BLOCK.has(e.code) || e.code.startsWith('Numpad')) e.preventDefault();
  if (!down.has(e.code)) pressedThisFrame.add(e.code);
  down.add(e.code);
});
window.addEventListener('keyup', (e) => { down.delete(e.code); releasedThisFrame.add(e.code); });
window.addEventListener('blur', () => { down.clear(); mouse.l = mouse.r = mouse.m = false; });

/** Keys seen down right now (for the keyboard test screen). */
export function keysDown(): string[] { return [...down]; }

// ---------------------------------------------------------------- mouse
export const mouse = { x: 0, y: 0, l: false, r: false, m: false, lDown: false, rDown: false, rUp: false, mDown: false, rHeld: 0, inside: false, active: false };
let mouseCanvas: HTMLElement | null = null;
export function attachMouse(el: HTMLElement) {
  mouseCanvas = el;
  el.addEventListener('contextmenu', (e) => e.preventDefault());
  el.addEventListener('pointermove', (e) => { const r = el.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * 2 - 1; mouse.y = -((e.clientY - r.top) / r.height * 2 - 1); mouse.inside = true; });
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width * 2 - 1; mouse.y = -((e.clientY - r.top) / r.height * 2 - 1);
    if (e.button === 0) { mouse.l = true; mouse.lDown = true; }
    if (e.button === 2) { mouse.r = true; mouse.rDown = true; mouse.rHeld = 0; }
    if (e.button === 1) { mouse.m = true; mouse.mDown = true; e.preventDefault(); }
    mouse.active = true;
  });
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (e.button === 0) mouse.l = false;
    if (e.button === 2) { mouse.r = false; mouse.rUp = true; }
    if (e.button === 1) mouse.m = false;
  });
  el.addEventListener('pointerleave', () => { mouse.inside = false; });
}
export function mouseElement() { return mouseCanvas; }

// ---------------------------------------------------------------- gamepads
const gpPrev: Record<number, boolean[]> = {};
const gpNow: Record<number, boolean[]> = {};
const gpAxes: Record<number, number[]> = {};
function pollGamepads() {
  const list = navigator.getGamepads ? navigator.getGamepads() : [];
  for (let i = 0; i < 4; i++) {
    const g = list[i];
    gpPrev[i] = gpNow[i] ?? [];
    if (!g || !g.connected) { gpNow[i] = []; gpAxes[i] = []; continue; }
    gpNow[i] = g.buttons.map((b) => b.pressed || b.value > 0.5);
    gpAxes[i] = [...g.axes];
  }
}
export function gamepadConnected(i: number): boolean { const l = navigator.getGamepads ? navigator.getGamepads() : []; return !!(l[i] && l[i]!.connected); }
export function rumble(dev: DeviceId, strength = 0.4, ms = 80) {
  if (!dev.startsWith('gp')) return;
  const g = navigator.getGamepads?.()[+dev[2]];
  const va = (g as unknown as { vibrationActuator?: { playEffect: (t: string, p: object) => Promise<unknown> } })?.vibrationActuator;
  va?.playEffect('dual-rumble', { duration: ms, strongMagnitude: strength, weakMagnitude: strength * 0.6 }).catch(() => {});
}

// ---------------------------------------------------------------- per frame
const navRepeat: Record<string, number> = {};
const empty = (): Pad => ({ mx: 0, mz: 0, grab: false, grabDown: false, grabUp: false, work: false, workDown: false, dash: false, dashDown: false, nav: null, pause: false, target: null, throwAt: null, stop: false });

const anyOf = (codes: string[], s: Set<string>) => codes.some((c) => s.has(c));

export function readPad(dev: DeviceId): Pad {
  const p = empty();
  if (dev.startsWith('kb')) {
    const k = KEYSETS[dev as 'kbA'];
    p.mx = (anyOf(k.right, down) ? 1 : 0) - (anyOf(k.left, down) ? 1 : 0);
    p.mz = (anyOf(k.down, down) ? 1 : 0) - (anyOf(k.up, down) ? 1 : 0);
    p.grab = anyOf(k.grab, down); p.grabDown = anyOf(k.grab, pressedThisFrame); p.grabUp = anyOf(k.grab, releasedThisFrame);
    p.work = anyOf(k.work, down); p.workDown = anyOf(k.work, pressedThisFrame);
    p.dash = anyOf(k.dash, down); p.dashDown = anyOf(k.dash, pressedThisFrame);
    if (anyOf(k.up, pressedThisFrame)) p.nav = 'up';
    else if (anyOf(k.down, pressedThisFrame)) p.nav = 'down';
    else if (anyOf(k.left, pressedThisFrame)) p.nav = 'left';
    else if (anyOf(k.right, pressedThisFrame)) p.nav = 'right';
    p.pause = pressedThisFrame.has('Escape');
  } else if (dev === 'mouse') {
    p.grab = mouse.r; p.grabDown = mouse.rDown; p.grabUp = mouse.rUp;
    p.dash = mouse.m; p.dashDown = mouse.mDown;
    p.workDown = false; p.work = false;
  } else if (dev.startsWith('gp')) {
    const i = +dev[2];
    const b = gpNow[i] ?? [], pb = gpPrev[i] ?? [], ax = gpAxes[i] ?? [];
    const dz = (v: number) => (Math.abs(v) < 0.22 ? 0 : v);
    p.mx = dz(ax[0] ?? 0) + (b[15] ? 1 : 0) - (b[14] ? 1 : 0);
    p.mz = dz(ax[1] ?? 0) + (b[13] ? 1 : 0) - (b[12] ? 1 : 0);
    const btn = (n: number) => !!b[n], pressed = (n: number) => !!b[n] && !pb[n], released = (n: number) => !b[n] && !!pb[n];
    p.grab = btn(0); p.grabDown = pressed(0); p.grabUp = released(0);
    p.work = btn(2) || btn(3) || btn(5); p.workDown = pressed(2) || pressed(3) || pressed(5);
    p.dash = btn(1) || btn(4); p.dashDown = pressed(1) || pressed(4);
    p.pause = pressed(9);
    // nav from stick with repeat guard
    const dir = Math.abs(p.mx) > Math.abs(p.mz) ? (p.mx > 0.6 ? 'right' : p.mx < -0.6 ? 'left' : null) : (p.mz > 0.6 ? 'down' : p.mz < -0.6 ? 'up' : null);
    const key = 'gp' + i;
    if (dir && navRepeat[key] !== 1) { p.nav = dir; navRepeat[key] = 1; }
    if (!dir) navRepeat[key] = 0;
  }
  const len = Math.hypot(p.mx, p.mz);
  if (len > 1) { p.mx /= len; p.mz /= len; }
  return p;
}

/** Called once per frame AFTER all reads. */
export function endFrame() {
  pressedThisFrame.clear(); releasedThisFrame.clear();
  mouse.lDown = mouse.rDown = mouse.rUp = mouse.mDown = false;
}
export function beginFrame(dt: number) {
  pollGamepads();
  if (mouse.r) mouse.rHeld += dt;
}

/** Which device just pressed its join button this frame (for the lobby). */
export function joinPresses(): DeviceId[] {
  const out: DeviceId[] = [];
  for (const id of ['kbA', 'kbB', 'kbC', 'kbD'] as const) {
    const k = KEYSETS[id];
    if (anyOf([...k.grab, ...k.work, ...k.dash], pressedThisFrame)) out.push(id);
  }
  for (let i = 0; i < 4; i++) {
    const b = gpNow[i] ?? [], pb = gpPrev[i] ?? [];
    if (b.some((v, n) => v && !pb[n])) out.push(('gp' + i) as DeviceId);
  }
  return out;
}
export function pressedCode(code: string) { return pressedThisFrame.has(code); }
