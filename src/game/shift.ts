/**
 * The shift engine: one island level on one shared screen. Players (human or bot) move, dash, pick up, drop, throw and
 * work at stations. Islands add their own logic (spawning, orders, rules) through the Logic interface.
 */
import * as THREE from 'three';
import { figure, item as itemMesh, label, station as stationMesh, floorRect, cloudPuff, setHat, PLAYER_COLORS, PLAYER_SHAPES, mesh, geo, type Figure } from '../core/art';
import { readPad, mouse, rumble, type DeviceId, type Pad } from '../core/input';
import { sfx } from '../core/audio';
import { Bot } from './bot';
import { el } from '../ui/dom';

export interface Seat { dev: DeviceId | 'bot'; name: string; char: number; hat: string | null; perks: string[]; idx: number }

export interface Floor { x: number; z: number; w: number; d: number; obj?: THREE.Object3D; move?: (t: number) => { x: number; z: number }; ice?: boolean; ox?: number; oz?: number; noBot?: boolean; color?: string }
export interface Wall { x: number; z: number; w: number; d: number }

export class Item {
  static n = 0;
  id = ++Item.n;
  obj = new THREE.Group();
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  holder: Player | null = null;
  on: Station | null = null;
  flying = false;
  thrower: Player | null = null;
  dead = false;
  age = 0;
  claim: Player | null = null;
  tag: THREE.Sprite | null = null;
  heavy = false;
  /** extra spin for bubbles etc. */
  bob = 0;
  data: Record<string, unknown> = {};
  constructor(public kind: string, public color: string, public text = '', public textColor = '#ffffff') {
    this.obj.add(itemMesh(kind, color));
    if (text) this.setText(text, textColor);
  }
  setText(text: string, bg = '#ffffff', fg = '#2a2036') {
    if (this.tag) this.obj.remove(this.tag);
    this.text = text;
    if (!text) { this.tag = null; return; }
    const long = text.length > 4;
    this.tag = label(text, { bg, fg, w: long ? 320 : 192, h: 128, scale: 0.36 });
    this.tag.position.y = 0.85;
    this.obj.add(this.tag);
  }
}

export class Station {
  static n = 0;
  id = ++Station.n;
  obj: THREE.Object3D;
  hold: Item[] = [];
  cap = 0;              // how many items can rest on top (0 = none)
  solid = true;
  progress = -1;        // 0..1 shows a bar; <0 hides
  bar: THREE.Group | null = null;
  sign: THREE.Sprite | null = null;
  claim: Player | null = null;
  topY = 0.9;
  data: Record<string, unknown> = {};
  /** item arrives (placed or thrown). Return true if the station took it (it decides what happens to it). */
  accept?: (it: Item, p: Player | null) => boolean;
  /** grab from the station (dispenser). */
  take?: (p: Player) => Item | null;
  /** hold the work button here. */
  work?: (p: Player, dt: number) => void;
  canWork?: (p: Player) => boolean;
  constructor(public kind: string, public x: number, public z: number, public w: number, public d: number, public color = '#4cc3b5', h = 0.9, model?: string) {
    this.obj = new THREE.Group();
    const m = stationMesh(model ?? kind, color, w, d, h);
    this.obj.add(m);
    this.obj.position.set(x, 0, z);
    this.topY = h;
  }
  setSign(text: string, bg = '#ffffff', fg = '#2a2036', y = 1.9, scale = 0.5) {
    if (this.sign) this.obj.remove(this.sign);
    const long = text.length > 5;
    this.sign = label(text, { bg, fg, w: long ? 384 : 224, h: 128, scale });
    this.sign.position.y = y;
    this.obj.add(this.sign);
  }
  contains(px: number, pz: number, pad = 0) { return Math.abs(px - this.x) <= this.w / 2 + pad && Math.abs(pz - this.z) <= this.d / 2 + pad; }
}

export class Player {
  pos = new THREE.Vector3();
  vel = new THREE.Vector3();
  face = Math.PI; // angle in XZ (0 = +x); start facing camera
  carry: Item | null = null;
  dashT = 0; dashCd = 0;
  fallT = 0; falling = false; spawn = new THREE.Vector3();
  grabT = -1; pickedThisPress = false;
  working: Station | null = null;
  walkPh = 0;
  fig: Figure;
  ring: THREE.Mesh;
  bot: Bot | null = null;
  human: boolean;
  stun = 0;
  pad: Pad | null = null;
  mouseAim: THREE.Vector3 | null = null;
  floorUnder: Floor | null = null;
  delivered = 0;
  prevWork = false;
  constructor(public seat: Seat, public color: string, public shape: string) {
    this.human = seat.dev !== 'bot';
    this.fig = figure('cr_' + seat.char, color, '#fff4e0');
    setHat(this.fig, seat.hat);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.42, 0.55, 28), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9 }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.03;
  }
  get speedMul() { return 1 + (this.seat.perks.includes('speed') ? 0.08 : 0); }
  get throwMul() { return 1 + (this.seat.perks.includes('throw') ? 0.15 : 0); }
  get dashMul() { return 1 + (this.seat.perks.includes('dash') ? 0.25 : 0); }
  get workMul() { return 1 + (this.seat.perks.includes('work') ? 0.2 : 0); }
  facing(): THREE.Vector3 { return new THREE.Vector3(Math.cos(this.face), 0, Math.sin(this.face)); }
}

export interface OrderView { id: number | string; icon?: string; text: string; sub?: string; t: number; max: number; color?: string; ok?: boolean }

export interface Logic {
  duration: number;
  thresholds: [number, number, number];
  setup(): void;
  update(dt: number): void;
  orders?(): OrderView[];
  botGoal(b: Player): Goal | null;
  /** status line in the HUD (optional) */
  status?(): string;
  /** item fell off the world */
  lost?(it: Item): void;
  /** called each frame for every item lying on a station */
  onEnd?(): void;
}

export type Goal =
  | { k: 'pick'; it: Item }
  | { k: 'take'; st: Station }
  | { k: 'drop'; st: Station }
  | { k: 'work'; st: Station }
  | { k: 'goto'; x: number; z: number }
  | { k: 'floor'; x: number; z: number }; // drop the carried item on the floor at x,z

export interface ShiftResult { score: number; stars: number; quit: boolean; card: boolean; delivered: number }

const GRAV = 15;
const PR = 0.32; // player radius

export class Shift {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(36, 1, 0.5, 300);
  players: Player[] = [];
  items: Item[] = [];
  stations: Station[] = [];
  floors: Floor[] = [];
  walls: Wall[] = [];
  bounds = { minX: -10, maxX: 10, minZ: -6, maxZ: 6 };
  logic!: Logic;
  score = 0;
  time = 0;          // elapsed shift seconds
  left = 0;          // seconds left
  running = false;
  paused = false;
  tutorial = false;  // tutor mode: no timer, logic should not auto-spawn
  ended = false;
  strength = 2;
  timeMul = 1;       // > 1 in assist mode (timers last longer)
  events = new Map<string, ((d: unknown) => void)[]>();
  hud: HTMLElement;
  popLayer: HTMLElement;
  pops: { el: HTMLElement; pos: THREE.Vector3; t: number }[] = [];
  sun: THREE.DirectionalLight;
  clouds: THREE.Object3D[] = [];
  cardItem: Item | null = null;
  cardTaken = false;
  cardAt = 0;
  delivered = 0;
  private raycaster = new THREE.Raycaster();
  private ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private resolveEnd: ((r: ShiftResult) => void) | null = null;
  private lastTick = -1;
  tick = 0;

  constructor(public renderer: THREE.WebGLRenderer, public seats: Seat[], public opts: { sky?: [string, string]; quality: number; assist: boolean; cardWanted: boolean; auto?: boolean }) {
    const sky = opts.sky ?? ['#9fd4f2', '#ffe4cf'];
    this.scene.background = skyTexture(sky[0], sky[1]);
    this.scene.fog = new THREE.Fog(sky[1], 40, 95);
    const hemi = new THREE.HemisphereLight('#ffffff', '#b8a7d9', 1.5);
    this.scene.add(hemi);
    this.sun = new THREE.DirectionalLight('#fff1dc', 2.2);
    this.sun.position.set(-8, 18, 10);
    if (opts.quality > 0) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(opts.quality > 1 ? 2048 : 1024, opts.quality > 1 ? 2048 : 1024);
      const c = this.sun.shadow.camera; c.left = -16; c.right = 16; c.top = 12; c.bottom = -12; c.near = 1; c.far = 50;
      this.sun.shadow.bias = -0.0008;
    }
    this.scene.add(this.sun, this.sun.target);
    // cloud sea
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(400, 400), new THREE.MeshBasicMaterial({ color: sky[1] }));
    sea.rotation.x = -Math.PI / 2; sea.position.y = -14; this.scene.add(sea);
    for (let i = 0; i < 26; i++) {
      const c = cloudPuff(1.5 + Math.random() * 2.5);
      c.position.set((Math.random() - 0.5) * 70, -6 - Math.random() * 7, (Math.random() - 0.5) * 50);
      this.scene.add(c); this.clouds.push(c);
    }
    this.timeMul = opts.assist ? 1.4 : 1;
    this.strength = seats.reduce((s, x) => s + (x.dev === 'bot' ? 0.5 : 1), 0);
    this.hud = el('div', 'shift-hud');
    this.popLayer = el('div', 'pops');
    document.getElementById('overlay')!.append(this.hud, this.popLayer);
  }

  // ------------------------------------------------------------------ building
  addFloor(f: Floor): Floor {
    if (!f.obj) f.obj = floorRect(f.w, f.d, f.color ?? '#cfe8b8', '#d8c3a5');
    f.obj.position.set(f.x, 0, f.z);
    f.ox = f.x; f.oz = f.z;
    this.scene.add(f.obj);
    this.floors.push(f);
    this.bounds.minX = Math.min(this.bounds.minX, f.x - f.w / 2); this.bounds.maxX = Math.max(this.bounds.maxX, f.x + f.w / 2);
    this.bounds.minZ = Math.min(this.bounds.minZ, f.z - f.d / 2); this.bounds.maxZ = Math.max(this.bounds.maxZ, f.z + f.d / 2);
    return f;
  }
  removeFloor(f: Floor) { this.floors = this.floors.filter((x) => x !== f); if (f.obj) this.scene.remove(f.obj); }
  addStation(s: Station): Station {
    this.scene.add(s.obj);
    this.stations.push(s);
    return s;
  }
  addWall(w: Wall, color?: string) {
    this.walls.push(w);
    if (color) { const m = mesh(geo.box(w.w, 0.8, w.d, 0.06), color); m.position.set(w.x, 0, w.z); this.scene.add(m); }
  }
  addDeco(o: THREE.Object3D, x: number, z: number, rot = 0, solid = 0) {
    o.position.set(x, 0, z); o.rotation.y = rot; this.scene.add(o);
    if (solid > 0) this.walls.push({ x, z, w: solid, d: solid });
  }
  addItem(it: Item, x: number, z: number, y = 0): Item {
    it.pos.set(x, y, z);
    it.obj.position.copy(it.pos);
    this.scene.add(it.obj);
    this.items.push(it);
    return it;
  }
  removeItem(it: Item) {
    if (it.dead) return;
    it.dead = true;
    if (it.holder) { it.holder.carry = null; it.holder = null; }
    if (it.on) { it.on.hold = it.on.hold.filter((x) => x !== it); it.on = null; }
    this.scene.remove(it.obj);
  }
  /** Put an item on a station top (no accept call). */
  rest(it: Item, st: Station) {
    if (it.holder) { it.holder.carry = null; it.holder = null; }
    it.flying = false;
    it.on = st; st.hold.push(it);
    this.layoutHold(st);
  }
  layoutHold(st: Station) {
    st.hold.forEach((it, i) => {
      const n = st.hold.length;
      const off = n === 1 ? 0 : (i - (n - 1) / 2) * Math.min(0.55, (st.w - 0.3) / Math.max(1, n - 1));
      it.pos.set(st.x + (st.w >= st.d ? off : 0), st.topY, st.z + (st.w < st.d ? off : 0));
    });
  }
  on(ev: string, fn: (d: unknown) => void) { const l = this.events.get(ev) ?? []; l.push(fn); this.events.set(ev, l); }
  off(ev: string) { this.events.delete(ev); }
  emit(ev: string, d?: unknown) { for (const f of this.events.get(ev) ?? []) f(d); }

  spawnPlayers(points: [number, number][]) {
    this.seats.forEach((seat, i) => {
      const p = new Player(seat, PLAYER_COLORS[seat.idx], PLAYER_SHAPES[seat.idx]);
      const pt = points[i % points.length];
      p.pos.set(pt[0], 0, pt[1]); p.spawn.copy(p.pos);
      this.scene.add(p.fig.root, p.ring);
      const tag = label(PLAYER_SHAPES[seat.idx] + ' ' + seat.name, { bg: PLAYER_COLORS[seat.idx], fg: '#ffffff', w: 320, h: 96, scale: 0.3, border: '#2a2036' });
      tag.position.y = p.fig.height + 0.35; p.fig.root.add(tag);
      if (seat.dev === 'bot' || this.opts.auto) p.bot = new Bot(p, this);
      this.players.push(p);
    });
  }

  // ------------------------------------------------------------------ geometry queries
  floorAt(x: number, z: number, pad = 0): Floor | null {
    for (const f of this.floors) if (Math.abs(x - f.x) <= f.w / 2 + pad && Math.abs(z - f.z) <= f.d / 2 + pad) return f;
    return null;
  }
  solidAt(x: number, z: number, r: number): boolean {
    for (const w of this.walls) if (Math.abs(x - w.x) < w.w / 2 + r && Math.abs(z - w.z) < w.d / 2 + r) return true;
    for (const s of this.stations) if (s.solid && Math.abs(x - s.x) < s.w / 2 + r && Math.abs(z - s.z) < s.d / 2 + r) return true;
    return false;
  }
  stationInFront(p: Player, filter?: (s: Station) => boolean): Station | null {
    const f = p.facing();
    let best: Station | null = null, bd = 9;
    for (const s of this.stations) {
      if (filter && !filter(s)) continue;
      // nearest point of the station rect to the player
      const nx = Math.max(s.x - s.w / 2, Math.min(p.pos.x, s.x + s.w / 2)), nz = Math.max(s.z - s.d / 2, Math.min(p.pos.z, s.z + s.d / 2));
      const dx = nx - p.pos.x, dz = nz - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.95) continue;
      const dot = d < 0.05 ? 1 : (dx * f.x + dz * f.z) / d;
      if (dot < 0.15) continue;
      const score = d - dot * 0.3;
      if (score < bd) { bd = score; best = s; }
    }
    return best;
  }
  itemNear(p: Player): Item | null {
    const f = p.facing();
    let best: Item | null = null, bd = 9;
    for (const it of this.items) {
      if (it.dead || it.holder || it.flying) continue;
      const dx = it.pos.x - p.pos.x, dz = it.pos.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 1.05) continue;
      if (it.on && !this.stationTakeable(it)) continue;
      const dot = d < 0.05 ? 1 : (dx * f.x + dz * f.z) / d;
      if (dot < -0.1) continue;
      const score = d - dot * 0.5;
      if (score < bd) { bd = score; best = it; }
    }
    return best;
  }
  private stationTakeable(it: Item) { return it.on ? it.on.cap > 0 || it.on.data.takeable === true : true; }

  // ------------------------------------------------------------------ actions
  doPick(p: Player): boolean {
    if (p.carry) return false;
    const wantG = (p.bot?.goal as { k?: string; it?: Item } | null);
    const wantIt = wantG && wantG.k === 'pick' ? wantG.it : undefined;
    if (wantIt && wantIt.on && !wantIt.dead && !wantIt.holder && Math.hypot(Math.max(0, Math.abs(wantIt.on.x - p.pos.x) - wantIt.on.w / 2), Math.max(0, Math.abs(wantIt.on.z - p.pos.z) - wantIt.on.d / 2)) < 0.9) { this.attach(p, wantIt); return true; }
    const it = this.itemNear(p);
    const st = this.stationInFront(p, (s) => !!s.take);
    if (it && (!st || Math.hypot(it.pos.x - p.pos.x, it.pos.z - p.pos.z) < 0.8)) { this.attach(p, it); return true; }
    // items resting on the station in front of us
    const holder = this.stationInFront(p, (s) => s.hold.length > 0 && (s.cap > 0 || s.data.takeable === true));
    if (holder && (!st || holder === st || Math.hypot(holder.x - p.pos.x, holder.z - p.pos.z) <= Math.hypot(st.x - p.pos.x, st.z - p.pos.z))) {
      const want = (p.bot?.goal as { k?: string; it?: Item } | null)?.it;
      const cand = want && holder.hold.includes(want) ? want : holder.hold.filter((h) => !h.dead).sort((a, b) => a.pos.distanceTo(p.pos) - b.pos.distanceTo(p.pos))[0];
      if (cand) { this.attach(p, cand); return true; }
    }
    if (st) {
      const got = st.take!(p);
      if (got) { if (got.dead === false && !this.items.includes(got)) this.addItem(got, st.x, st.z, st.topY); this.attach(p, got); return true; }
    }
    return false;
  }
  attach(p: Player, it: Item) {
    if (it.on) { const st = it.on; st.hold = st.hold.filter((x) => x !== it); it.on = null; this.layoutHold(st); this.emit('unrest', { it, st }); }
    it.holder = p; it.flying = false; it.claim = null;
    p.carry = it;
    sfx('pick'); rumble(p.seat.dev as DeviceId, 0.2, 40);
    this.emit('pick', { p, it });
  }
  doPlace(p: Player): boolean {
    const it = p.carry;
    if (!it) return false;
    const st = this.stationInFront(p, (s) => !!s.accept || s.cap > 0);
    if (st) {
      p.carry = null; it.holder = null;
      if (st.accept && st.accept(it, p)) { this.emit('place', { p, it, st }); return true; }
      if (it.dead) return true;
      if (st.cap > st.hold.length) { this.rest(it, st); sfx('drop'); this.emit('place', { p, it, st }); return true; }
      p.carry = it; it.holder = p;
      this.bounceFx(st);
      return false;
    }
    // drop on the floor in front
    const f = p.facing();
    const x = p.pos.x + f.x * 0.6, z = p.pos.z + f.z * 0.6;
    p.carry = null; it.holder = null;
    if (this.floorAt(x, z)) { it.pos.set(x, 0, z); sfx('drop'); }
    else { it.pos.set(x, 0.6, z); it.vel.set(f.x, 0, f.z); it.flying = true; it.thrower = p; }
    this.emit('drop', { p, it });
    return true;
  }
  doThrow(p: Player, at?: { x: number; z: number }) {
    const it = p.carry;
    if (!it) return;
    p.carry = null; it.holder = null;
    let dir = p.facing(), dist = 6.2 * p.throwMul * (it.heavy ? 0.45 : 1);
    if (at) { const d = new THREE.Vector3(at.x - p.pos.x, 0, at.z - p.pos.z); const l = d.length(); if (l > 0.3) { dir = d.normalize(); dist = Math.min(dist, Math.max(2, l)); p.face = Math.atan2(dir.z, dir.x); } }
    const tFlight = 0.55;
    it.vel.set(dir.x * dist / tFlight, GRAV * tFlight / 2 + 0.2, dir.z * dist / tFlight);
    it.pos.set(p.pos.x + dir.x * 0.4, 1.0, p.pos.z + dir.z * 0.4);
    it.flying = true; it.thrower = p;
    sfx('throw'); rumble(p.seat.dev as DeviceId, 0.3, 60);
    this.emit('throw', { p, it });
  }
  bounceFx(st: Station) { sfx('bad'); this.popAt('✖', new THREE.Vector3(st.x, 1.6, st.z), '#ff6b5b'); }

  // ------------------------------------------------------------------ feedback
  popAt(text: string, pos: THREE.Vector3, color = '#2a2036') {
    const e = el('div', 'pop', text);
    e.style.color = color;
    this.popLayer.append(e);
    this.pops.push({ el: e, pos: pos.clone(), t: 0 });
  }
  addScore(n: number, at?: THREE.Vector3) {
    if (this.tutorial) n = 0;
    this.score = Math.max(0, this.score + n);
    if (at && n) this.popAt((n > 0 ? '+' : '') + n, at.clone().setY(at.y + 1.4), n > 0 ? '#16a34a' : '#e5484d');
  }
  good(at: THREE.Vector3, pts = 20, text?: string) { this.addScore(pts, at); sfx('ok'); this.delivered++; if (text) this.popAt(text, at.clone().setY(at.y + 2), '#2a2036'); this.emit('good', { at, pts }); }
  bad(at: THREE.Vector3, pts = -5, text?: string) { this.addScore(pts, at); sfx('bad'); if (text) this.popAt(text, at.clone().setY(at.y + 2), '#e5484d'); this.emit('bad', { at, pts }); }
  toast(text: string, ms = 2200) {
    const e = el('div', 'toast', text);
    document.getElementById('overlay')!.append(e);
    setTimeout(() => e.classList.add('out'), ms);
    setTimeout(() => e.remove(), ms + 500);
  }

  // ------------------------------------------------------------------ run
  starsFor(score: number): number {
    const k = this.scaleK();
    const th = this.logic.thresholds.map((t) => Math.round(t * k));
    return score >= th[2] ? 3 : score >= th[1] ? 2 : score >= th[0] ? 1 : 0;
  }
  scaleK() { const s = Math.min(4, Math.max(1, this.strength)); return 0.55 + 0.25 * s - (s > 3 ? (s - 3) * 0.1 : 0); }
  thresholdsScaled() { const k = this.scaleK(); return this.logic.thresholds.map((t) => Math.round(t * k)); }

  start(logic: Logic, tutorial = false): Promise<ShiftResult> {
    this.logic = logic;
    this.tutorial = tutorial;
    logic.setup();
    this.fitCamera();
    this.left = logic.duration * (this.opts.assist ? 1.15 : 1);
    this.running = true;
    this.cardAt = this.opts.cardWanted && !tutorial ? this.left * (0.35 + Math.random() * 0.3) : -1;
    return new Promise((res) => { this.resolveEnd = res; });
  }
  fitCamera() {
    const b = this.bounds;
    const cx = (b.minX + b.maxX) / 2, cz = (b.minZ + b.maxZ) / 2;
    const w = b.maxX - b.minX + 1.5, d = b.maxZ - b.minZ + 2.2;
    const aspect = this.renderer.domElement.clientWidth / Math.max(1, this.renderer.domElement.clientHeight);
    this.camera.aspect = aspect;
    const pitch = THREE.MathUtils.degToRad(54);
    const vfov = THREE.MathUtils.degToRad(this.camera.fov);
    const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
    const distW = (w / 2) / Math.tan(hfov / 2);
    const distD = (d * Math.sin(pitch) / 2 + 1.0) / Math.tan(vfov / 2);
    const dist = Math.max(distW, distD) * 1.02;
    this.camera.position.set(cx, Math.sin(pitch) * dist, cz + Math.cos(pitch) * dist);
    this.camera.lookAt(cx, 0, cz + 0.35);
    this.camera.updateProjectionMatrix();
    this.sun.target.position.set(cx, 0, cz); this.sun.position.set(cx - 8, 18, cz + 10);
  }
  end(quit = false) {
    if (this.ended) return;
    this.ended = true; this.running = false;
    this.logic.onEnd?.();
    const stars = this.starsFor(this.score);
    this.resolveEnd?.({ score: this.score, stars, quit, card: this.cardTaken, delivered: this.delivered });
  }
  dispose() {
    this.hud.remove(); this.popLayer.remove();
    this.scene.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && m.geometry && !(m.geometry as unknown as { _keep?: boolean })._keep) { /* shared geometries are cached; leave them */ } });
    this.scene.clear();
  }

  /** test hook: ?speed=N runs N simulation steps per frame (slow headless browsers) */
  steps = Math.max(1, Math.min(8, Number(new URLSearchParams(location.search).get('speed')) || 1));
  update(dt: number) {
    if (!this.running || this.paused) { this.render(); return; }
    for (let k = 0; k < this.steps && this.running; k++) this.step(dt);
    if (this.ended) return;
    this.render();
    this.renderHud();
  }
  private step(dt: number) {
    dt = Math.min(dt, 1 / 20);
    this.time += dt;
    if (!this.tutorial) {
      this.left -= dt;
      const sec = Math.ceil(this.left);
      if (sec !== this.lastTick && sec <= 10 && sec > 0) { sfx('tick'); this.lastTick = sec; }
      if (this.left <= 0) { this.left = 0; this.end(); return; }
      if (this.cardAt > 0 && this.left < this.cardAt && !this.cardItem && !this.cardTaken) this.spawnCard();
    }
    this.tick++;
    // floors that move
    for (const f of this.floors) if (f.move) {
      const p = f.move(this.time);
      const dx = p.x - f.x, dz = p.z - f.z;
      for (const pl of this.players) if (pl.floorUnder === f && !pl.falling) { pl.pos.x += dx; pl.pos.z += dz; }
      for (const it of this.items) if (!it.holder && !it.flying && !it.on && this.floorAt(it.pos.x, it.pos.z) === f) { it.pos.x += dx; it.pos.z += dz; }
      f.x = p.x; f.z = p.z; f.obj!.position.set(f.x, 0, f.z);
    }
    for (const p of this.players) this.updatePlayer(p, dt);
    this.collidePlayers();
    this.logic.update(dt);
    for (const it of this.items) this.updateItem(it, dt);
    this.items = this.items.filter((i) => !i.dead);
    for (const s of this.stations) this.updateBar(s);
    for (const c of this.clouds) { c.position.x += dt * 0.4; if (c.position.x > 40) c.position.x = -40; }
  }

  private updatePlayer(p: Player, dt: number) {
    if (p.falling) {
      p.fallT += dt;
      p.pos.y -= (3 + p.fallT * 14) * dt;
      if (p.fallT > 1.3) {
        p.falling = false; p.fallT = 0; p.pos.copy(p.spawn); p.vel.set(0, 0, 0); p.stun = 0.5;
        this.popAt('🎈', p.pos.clone().setY(1.6));
      }
      this.pose(p, dt, 0);
      return;
    }
    let pad: Pad;
    if (p.bot && this.tutorial && !this.opts.auto) pad = { mx: 0, mz: 0, grab: false, grabDown: false, grabUp: false, work: false, workDown: false, dash: false, dashDown: false, nav: null, pause: false, target: null, throwAt: null, stop: false };
    else if (p.bot) pad = p.bot.think(dt);
    else if (p.seat.dev === 'mouse') pad = this.mousePad(p, dt);
    else pad = readPad(p.seat.dev as DeviceId);
    if (pad.work && !p.prevWork) pad.workDown = true;
    p.prevWork = pad.work;
    p.pad = pad;
    if (p.stun > 0) { p.stun -= dt; pad.mx = pad.mz = 0; }
    // grab / drop / throw
    if (pad.grabDown) {
      if (p.carry) { p.grabT = 0; p.pickedThisPress = false; }
      else { p.pickedThisPress = this.doPick(p); p.grabT = p.pickedThisPress ? -1 : -1; }
    }
    if (p.carry && p.grabT >= 0) {
      if (pad.grab) p.grabT += dt;
      if (pad.grabUp || (!pad.grab && p.grabT >= 0)) {
        if (pad.throwAt) this.doThrow(p, pad.throwAt);
        else if (p.grabT > 0.26 && !p.carry.data.noThrow) this.doThrow(p);
        else this.doPlace(p);
        p.grabT = -1;
      }
    }
    // work
    p.working = null;
    if (pad.work && !p.carry) {
      const st = this.stationInFront(p, (s) => !!s.work && (!s.canWork || s.canWork(p)));
      if (st) { st.work!(p, dt * p.workMul); p.working = st; }
    } else if (pad.work && p.carry) {
      const st = this.stationInFront(p, (s) => !!s.work && !!s.canWork && s.canWork(p));
      if (st) { st.work!(p, dt * p.workMul); p.working = st; }
    }
    // move
    const ice = p.floorUnder?.ice;
    let speed = 4.4 * p.speedMul * (p.carry?.heavy ? 0.55 : 1) * (p.bot ? p.bot.skill : 1);
    if (p.working) speed = 0;
    const want = new THREE.Vector3(pad.mx, 0, pad.mz).multiplyScalar(speed);
    const acc = ice ? 3 : 22;
    p.vel.x += (want.x - p.vel.x) * Math.min(1, acc * dt);
    p.vel.z += (want.z - p.vel.z) * Math.min(1, acc * dt);
    if (pad.dashDown && p.dashCd <= 0 && !p.working) {
      const f = (Math.abs(pad.mx) + Math.abs(pad.mz) > 0.1) ? new THREE.Vector3(pad.mx, 0, pad.mz).normalize() : p.facing();
      p.vel.copy(f.multiplyScalar(11 * p.dashMul)); p.dashT = 0.16; p.dashCd = 0.55;
      sfx('dash'); this.emit('dash', p);
    }
    if (p.dashT > 0) p.dashT -= dt;
    if (p.dashCd > 0) p.dashCd -= dt;
    if (Math.hypot(pad.mx, pad.mz) > 0.15) p.face = lerpAngle(p.face, Math.atan2(pad.mz, pad.mx), Math.min(1, dt * 16));
    // integrate with wall sliding
    const nx = p.pos.x + p.vel.x * dt, nz = p.pos.z + p.vel.z * dt;
    if (!this.solidAt(nx, p.pos.z, PR)) p.pos.x = nx; else p.vel.x = 0;
    if (!this.solidAt(p.pos.x, nz, PR)) p.pos.z = nz; else p.vel.z = 0;
    // floor check
    p.floorUnder = this.floorAt(p.pos.x, p.pos.z, 0.05);
    if (!p.floorUnder) {
      p.falling = true; p.fallT = 0; sfx('whoosh');
      if (p.carry) { const it = p.carry; p.carry = null; it.holder = null; it.flying = true; it.vel.set(0, 0, 0); it.pos.copy(p.pos).setY(0.8); }
      this.emit('fall', p);
    }
    this.pose(p, dt, Math.hypot(p.vel.x, p.vel.z));
  }

  private mousePad(p: Player, dt: number): Pad {
    const pad: Pad = { mx: 0, mz: 0, grab: false, grabDown: false, grabUp: false, work: false, workDown: false, dash: false, dashDown: false, nav: null, pause: false, target: null, throwAt: null, stop: false };
    this.raycaster.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), this.camera);
    const hit = new THREE.Vector3();
    const ok = this.raycaster.ray.intersectPlane(this.ground, hit);
    if (mouse.l && ok) p.mouseAim = hit.clone();
    if (p.mouseAim) {
      const dx = p.mouseAim.x - p.pos.x, dz = p.mouseAim.z - p.pos.z, d = Math.hypot(dx, dz);
      if (d > 0.25) { pad.mx = dx / d * Math.min(1, d * 1.5); pad.mz = dz / d * Math.min(1, d * 1.5); } else if (!mouse.l) p.mouseAim = null;
    }
    // right button: tap = pick/drop (or throw toward the cursor when far), hold without carrying = work
    if (mouse.rDown) {
      if (ok) { const a = Math.atan2(hit.z - p.pos.z, hit.x - p.pos.x); if (Math.hypot(hit.x - p.pos.x, hit.z - p.pos.z) > 0.3) p.face = a; }
      pad.grabDown = true; pad.grab = true;
    } else if (mouse.r) { pad.grab = true; if (!p.carry && mouse.rHeld > 0.18) { pad.work = true; pad.grab = false; } }
    if (mouse.rUp) {
      pad.grabUp = true;
      if (p.carry && ok && Math.hypot(hit.x - p.pos.x, hit.z - p.pos.z) > 2.2) pad.throwAt = { x: hit.x, z: hit.z };
    }
    pad.dashDown = mouse.mDown;
    if (p.carry && p.grabT >= 0 && pad.grabUp && !pad.throwAt) p.grabT = 0; // tap = place
    void dt;
    return pad;
  }

  private collidePlayers() {
    for (let i = 0; i < this.players.length; i++) for (let j = i + 1; j < this.players.length; j++) {
      const a = this.players[i], b = this.players[j];
      if (a.falling || b.falling) continue;
      const dx = b.pos.x - a.pos.x, dz = b.pos.z - a.pos.z, d = Math.hypot(dx, dz);
      if (d < PR * 2 && d > 0.001) {
        const push = (PR * 2 - d) / 2, nx = dx / d, nz = dz / d;
        const dashA = a.dashT > 0, dashB = b.dashT > 0;
        const ka = dashA && !dashB ? 0.1 : 1, kb = dashB && !dashA ? 0.1 : 1;
        if (!this.solidAt(a.pos.x - nx * push * ka, a.pos.z - nz * push * ka, PR)) { a.pos.x -= nx * push * ka; a.pos.z -= nz * push * ka; }
        if (!this.solidAt(b.pos.x + nx * push * kb, b.pos.z + nz * push * kb, PR)) { b.pos.x += nx * push * kb; b.pos.z += nz * push * kb; }
        if (dashA && !dashB) { b.vel.x += nx * 7; b.vel.z += nz * 7; b.stun = 0.25; sfx('bump'); }
        if (dashB && !dashA) { a.vel.x -= nx * 7; a.vel.z -= nz * 7; a.stun = 0.25; sfx('bump'); }
      }
    }
  }

  private pose(p: Player, dt: number, speed: number) {
    const r = p.fig.rig, root = p.fig.root;
    root.position.copy(p.pos);
    root.rotation.y = -p.face - Math.PI / 2;
    p.ring.position.set(p.pos.x, p.falling ? -50 : 0.03, p.pos.z);
    p.walkPh += dt * (speed > 0.3 ? 4 + speed * 2.2 : 0);
    const sw = speed > 0.3 ? Math.sin(p.walkPh) * Math.min(0.75, speed * 0.17) : 0;
    r.parts.LegL.rotation.x = sw; r.parts.LegR.rotation.x = -sw;
    const bob = speed > 0.3 ? Math.abs(Math.sin(p.walkPh)) * 0.06 : Math.sin(this.time * 2.4 + p.seat.idx) * 0.012;
    r.parts.Body.position.y = r.rest.Body.y + bob;
    r.parts.Body.rotation.z = speed > 0.3 ? Math.sin(p.walkPh) * 0.05 : 0;
    r.parts.Body.rotation.x = p.dashT > 0 ? -0.45 : p.working ? -0.15 : 0;
    if (p.carry) { r.parts.ArmL.rotation.x = 1.35; r.parts.ArmR.rotation.x = 1.35; }
    else if (p.working) { const w = Math.sin(this.time * 18) * 0.4; r.parts.ArmL.rotation.x = 1.0 + w; r.parts.ArmR.rotation.x = 1.0 - w; }
    else { r.parts.ArmL.rotation.x = -sw * 0.8; r.parts.ArmR.rotation.x = sw * 0.8; }
    if (p.falling) { r.parts.ArmL.rotation.x = 2.8; r.parts.ArmR.rotation.x = 2.8; }
    // carried item position
    if (p.carry) {
      const f = p.facing();
      p.carry.pos.set(p.pos.x + f.x * 0.42, p.fig.height * 0.42 + bob, p.pos.z + f.z * 0.42);
    }
    const spin = p.fig.hatSlot.getObjectByName('spin');
    if (spin) spin.rotation.y += dt * 12;
  }

  private updateItem(it: Item, dt: number) {
    it.age += dt;
    if (it.flying) {
      it.vel.y -= GRAV * dt;
      it.pos.addScaledVector(it.vel, dt);
      // catch by an empty-handed player
      for (const p of this.players) {
        if (p === it.thrower || p.carry || p.falling) continue;
        if (Math.hypot(p.pos.x - it.pos.x, p.pos.z - it.pos.z) < 0.75 && it.pos.y < 1.6 && it.pos.y > 0.3) { it.flying = false; this.attach(p, it); this.popAt('תפיסה!', p.pos.clone().setY(2.2), '#16b3a3'); return; }
      }
      // land on a station
      for (const s of this.stations) {
        if (it.pos.y <= s.topY + 0.15 && it.vel.y < 0 && s.contains(it.pos.x, it.pos.z, 0.15) && (s.accept || s.cap > 0)) {
          it.flying = false; it.vel.set(0, 0, 0);
          const thrower = it.thrower;
          if (s.accept && s.accept(it, thrower)) { this.emit('place', { p: thrower, it, st: s }); return; }
          if (it.dead) return;
          if (s.cap > s.hold.length) { this.rest(it, s); sfx('land'); return; }
          // bounce off
          it.flying = true; it.vel.set(-it.vel.x * 0.2, 3, -it.vel.z * 0.2); it.pos.y = s.topY + 0.2;
          this.bounceFx(s);
          return;
        }
        if (s.solid && it.pos.y < s.topY - 0.05 && s.contains(it.pos.x, it.pos.z, 0)) { it.vel.x *= -0.3; it.vel.z *= -0.3; }
      }
      if (it.pos.y <= 0) {
        if (this.floorAt(it.pos.x, it.pos.z) && it.pos.y > -0.3) { it.pos.y = 0; it.flying = false; it.vel.set(0, 0, 0); sfx('land'); this.emit('land', it); }
        else if (it.pos.y < -6) { this.removeItem(it); sfx('splash'); this.logic.lost?.(it); this.emit('lost', it); }
      }
    } else if (!it.holder && !it.on) {
      const f = this.floorAt(it.pos.x, it.pos.z);
      if (!f) { it.flying = true; it.vel.set(0, 0, 0); }
    }
    if (it.bob) it.obj.rotation.y += dt * it.bob;
    it.obj.position.copy(it.pos);
    if (it.kind === 'it_bubble' && !it.holder) it.obj.position.y += Math.sin(it.age * 3 + it.id) * 0.05;
  }

  private updateBar(s: Station) {
    if (s.progress < 0) { if (s.bar) s.bar.visible = false; return; }
    if (!s.bar) {
      s.bar = new THREE.Group();
      const bg = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.16), new THREE.MeshBasicMaterial({ color: '#2a2036', depthTest: false }));
      const fg = new THREE.Mesh(new THREE.PlaneGeometry(0.94, 0.1), new THREE.MeshBasicMaterial({ color: '#4cd964', depthTest: false }));
      fg.name = 'fg'; fg.position.z = 0.001; bg.renderOrder = 11; fg.renderOrder = 12;
      s.bar.add(bg, fg); s.bar.position.set(0, s.topY + 0.9, 0);
      s.obj.add(s.bar);
    }
    s.bar.visible = true;
    s.bar.quaternion.copy(this.camera.quaternion);
    const fg = s.bar.getObjectByName('fg')!;
    const v = Math.max(0.001, Math.min(1, s.progress));
    fg.scale.x = v; fg.position.x = -0.47 * (1 - v);
  }

  private spawnCard() {
    // put the album card somewhere free on a floor
    for (let tries = 0; tries < 40; tries++) {
      const f = this.floors[Math.floor(Math.random() * this.floors.length)];
      if (f.move) continue;
      const x = f.x + (Math.random() - 0.5) * (f.w - 1.5), z = f.z + (Math.random() - 0.5) * (f.d - 1.5);
      if (this.solidAt(x, z, 0.5)) continue;
      const it = new Item('it_card', '#ffc94a', '★', '#ffc94a');
      it.data.album = true; it.bob = 2;
      this.addItem(it, x, z, 0.3);
      this.cardItem = it;
      this.on('pick', (d) => {
        const { it: got } = d as { it: Item };
        if (got === this.cardItem && !this.cardTaken) {
          this.cardTaken = true; this.removeItem(got); this.cardItem = null;
          sfx('star'); this.toast('★ מצאתם קלף ידע נסתר! הוא נכנס לאלבום');
        }
      });
      return;
    }
  }

  private renderHud() {
    const L = this.logic;
    const th = this.thresholdsScaled();
    const pct = Math.min(1, this.score / th[2]);
    const orders = L.orders?.() ?? [];
    const time = this.tutorial ? '' : `<div class="hud-time ${this.left < 30 ? 'hurry' : ''}">${fmtTime(this.left)}</div>`;
    const marks = th.map((t, i) => `<i style="right:${(t / th[2]) * 100}%" class="${this.score >= t ? 'got' : ''}">★</i>`).join('');
    const status = L.status?.() ?? '';
    const ord = orders.map((o) => `<div class="order ${o.ok ? 'ok' : ''}" style="--c:${o.color ?? '#4cc3b5'}"><b>${o.icon ?? ''}</b><span>${o.text}</span>${o.sub ? `<small>${o.sub}</small>` : ''}<em style="width:${Math.max(0, Math.min(1, o.t / o.max)) * 100}%" class="${o.t / o.max < 0.3 ? 'low' : ''}"></em></div>`).join('');
    const html = `<div class="hud-top">${time}<div class="hud-score">${this.tutorial ? 'אימון' : this.score}<div class="starbar"><div class="fill" style="width:${pct * 100}%"></div>${marks}</div></div></div><div class="orders">${ord}</div>${status ? `<div class="hud-status">${status}</div>` : ''}`;
    if (html !== this.hud.dataset.h) { this.hud.innerHTML = html; this.hud.dataset.h = html; }
  }

  render() {
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    if (Math.abs(this.camera.aspect - w / h) > 0.01) this.fitCamera();
    this.renderer.render(this.scene, this.camera);
    // floating pops
    const v = new THREE.Vector3();
    for (const p of this.pops) {
      p.t += 1 / 60;
      v.copy(p.pos); v.y += p.t * 1.2;
      v.project(this.camera);
      p.el.style.transform = `translate(${(v.x + 1) / 2 * w}px, ${(1 - v.y) / 2 * h}px) translate(-50%,-50%)`;
      p.el.style.opacity = String(Math.max(0, 1 - p.t / 1.1));
    }
    this.pops = this.pops.filter((p) => { if (p.t > 1.1) { p.el.remove(); return false; } return true; });
  }
  /** screen position of a world point (for the tutor arrow) */
  screenOf(pos: THREE.Vector3) {
    const v = pos.clone().project(this.camera);
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    return { x: (v.x + 1) / 2 * w, y: (1 - v.y) / 2 * h };
  }
}

function lerpAngle(a: number, b: number, t: number) { let d = b - a; while (d > Math.PI) d -= Math.PI * 2; while (d < -Math.PI) d += Math.PI * 2; return a + d * t; }
export function fmtTime(s: number) { s = Math.max(0, Math.ceil(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); }
function skyTexture(top: string, bottom: string) {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, top); gr.addColorStop(1, bottom); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
