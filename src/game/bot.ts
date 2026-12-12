/** Bot teammates: ask the island for a goal, walk there on a grid path, then pick, drop or work. */
import type { Goal, Item, Player, Shift, Station } from './shift';
import type { Pad } from '../core/input';

const CELL = 0.5;

export class Bot {
  goal: Goal | null = null;
  path: { x: number; z: number }[] = [];
  replan = 0;
  wait = 0;
  stuck = 0;
  noRoute = false;
  lastPos = { x: 0, z: 0 };
  skill = 0.86;
  idle = 0;
  constructor(public p: Player, public G: Shift) { this.wait = 0.6 + p.seat.idx * 0.3; }

  think(dt: number): Pad {
    const pad: Pad = { mx: 0, mz: 0, grab: false, grabDown: false, grabUp: false, work: false, workDown: false, dash: false, dashDown: false, nav: null, pause: false, target: null, throwAt: null, stop: false };
    const G = this.G, p = this.p;
    if (this.wait > 0) { this.wait -= dt; return pad; }
    // validate goal
    if (this.goal && !this.valid(this.goal)) this.clear();
    if (!this.goal) {
      this.goal = G.logic.botGoal(p);
      this.path = []; this.replan = 0;
      if (!this.goal) { this.wait = 0.4; return pad; }
      if (this.goal.k === 'pick') this.goal.it.claim = p;
      if (this.goal.k === 'take' || this.goal.k === 'work') { /* stations can be shared */ }
    }
    const g = this.goal;
    const tgt = this.targetPoint(g);
    if (!tgt) { this.clear(); return pad; }
    const dx = tgt.x - p.pos.x, dz = tgt.z - p.pos.z, d = Math.hypot(dx, dz);
    const reach = g.k === 'goto' || g.k === 'floor' ? 0.35 : g.k === 'pick' && !g.it.on ? 0.7 : 0.25;
    if (d > reach) {
      this.replan -= dt;
      if (this.replan <= 0 || this.path.length === 0) { this.path = this.findPath(p.pos.x, p.pos.z, tgt.x, tgt.z); this.replan = 0.7; if (this.noRoute) { this.clear(); this.wait = 0.6; return pad; } }
      let wp = this.path[0];
      while (wp && Math.hypot(wp.x - p.pos.x, wp.z - p.pos.z) < 0.3 && this.path.length > 1) { this.path.shift(); wp = this.path[0]; }
      if (!wp) {
        // no walkable route: never walk straight off a ledge, give up on this goal instead
        if (this.noRoute) { this.clear(); this.wait = 0.6; return pad; }
        wp = tgt;
      }
      const wx = wp.x - p.pos.x, wz = wp.z - p.pos.z, wd = Math.hypot(wx, wz) || 1;
      pad.mx = wx / wd; pad.mz = wz / wd;
      // stuck detection
      if (Math.hypot(p.pos.x - this.lastPos.x, p.pos.z - this.lastPos.z) < 0.02) this.stuck += dt; else this.stuck = 0;
      this.lastPos = { x: p.pos.x, z: p.pos.z };
      if (this.stuck > 1.2) { this.stuck = 0; this.replan = 0; pad.mx += (Math.random() - 0.5) * 2; pad.mz += (Math.random() - 0.5) * 2; if (this.stuckCount++ > 3) { this.clear(); this.wait = 0.5; } }
      return pad;
    }
    // arrived: face the target and act
    const look = this.lookPoint(g);
    if (look) p.face = Math.atan2(look.z - p.pos.z, look.x - p.pos.x);
    switch (g.k) {
      case 'pick': if (!p.carry) G.doPick(p); this.after(); break;
      case 'take': if (!p.carry) G.doPick(p); this.after(); break;
      case 'drop': if (p.carry) { if (G.stationInFront(p, (s) => s === g.st)) G.doPlace(p); else { this.stuckCount++; if (this.stuckCount > 6) { this.clear(); this.wait = 0.4; } else { this.path = []; this.replan = 0; } break; } } this.after(); break;
      case 'floor': if (p.carry) G.doPlace(p); this.after(); break;
      case 'work': pad.work = true; this.workT += dt; if (this.workT > 6 || !this.valid(g)) this.after(); break;
      case 'goto': this.after(); break;
    }
    return pad;
  }
  private stuckCount = 0;
  private workT = 0;
  private after() { this.clear(); this.wait = 0.25 + Math.random() * 0.35; }
  clear() { if (this.goal && this.goal.k === 'pick' && this.goal.it.claim === this.p) this.goal.it.claim = null; this.goal = null; this.path = []; this.stuckCount = 0; this.workT = 0; }

  private valid(g: Goal): boolean {
    const p = this.p;
    switch (g.k) {
      case 'pick': return !g.it.dead && !g.it.holder && !p.carry && (!g.it.claim || g.it.claim === p);
      case 'take': return !p.carry;
      case 'drop': case 'floor': return !!p.carry;
      case 'work': return !g.st.canWork || g.st.canWork(p);
      default: return true;
    }
  }
  private targetPoint(g: Goal): { x: number; z: number } | null {
    switch (g.k) {
      case 'pick': return this.approach(g.it.pos.x, g.it.pos.z, 0.55, g.it.on ?? null);
      case 'take': case 'drop': case 'work': return this.approachStation(g.st);
      case 'goto': return { x: g.x, z: g.z };
      case 'floor': return { x: g.x, z: g.z };
    }
  }
  private lookPoint(g: Goal) {
    switch (g.k) {
      case 'pick': return { x: g.it.pos.x, z: g.it.pos.z };
      case 'take': case 'drop': case 'work': return { x: g.st.x, z: g.st.z };
      case 'floor': return { x: this.p.pos.x + Math.cos(this.p.face), z: this.p.pos.z + Math.sin(this.p.face) };
      default: return null;
    }
  }
  /** best standing point next to a station: the free walkable point on its edge nearest to the bot */
  private approachStation(st: Station) {
    const cands: { x: number; z: number }[] = [];
    const ox = st.w / 2 + 0.45, oz = st.d / 2 + 0.45;
    for (let t = -1; t <= 1; t += 0.5) {
      cands.push({ x: st.x + t * (st.w / 2 - 0.1), z: st.z - oz }, { x: st.x + t * (st.w / 2 - 0.1), z: st.z + oz });
      cands.push({ x: st.x - ox, z: st.z + t * (st.d / 2 - 0.1) }, { x: st.x + ox, z: st.z + t * (st.d / 2 - 0.1) });
    }
    return this.bestOf(cands);
  }
  private approach(x: number, z: number, r: number, st: Station | null) {
    if (st) return this.approachStation(st);
    const cands: { x: number; z: number }[] = [];
    for (let a = 0; a < 8; a++) cands.push({ x: x + Math.cos(a / 8 * Math.PI * 2) * r, z: z + Math.sin(a / 8 * Math.PI * 2) * r });
    return this.bestOf(cands);
  }
  private bestOf(c: { x: number; z: number }[]) {
    const G = this.G, p = this.p;
    let best: { x: number; z: number } | null = null, bd = 1e9;
    for (const q of c) {
      if (!G.floorAt(q.x, q.z, -0.15) || G.solidAt(q.x, q.z, 0.3)) continue;
      const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z);
      if (d < bd) { bd = d; best = q; }
    }
    return best;
  }

  // ---------------------------------------------------------------- A*
  findPath(sx: number, sz: number, tx: number, tz: number): { x: number; z: number }[] {
    const G = this.G, b = G.bounds;
    const W = Math.ceil((b.maxX - b.minX) / CELL) + 1, H = Math.ceil((b.maxZ - b.minZ) / CELL) + 1;
    const ix = (x: number) => Math.round((x - b.minX) / CELL), iz = (z: number) => Math.round((z - b.minZ) / CELL);
    const wx = (i: number) => b.minX + i * CELL, wz = (j: number) => b.minZ + j * CELL;
    const ok = (i: number, j: number) => {
      if (i < 0 || j < 0 || i >= W || j >= H) return false;
      const x = wx(i), z = wz(j);
      const f = G.floorAt(x, z);
      if (!f || f.noBot || G.solidAt(x, z, 0.28)) return false;
      // margin from the edge, measured on the union of floors (seams between floors are fine)
      const m = 0.22;
      return !!G.floorAt(x + m, z) && !!G.floorAt(x - m, z) && !!G.floorAt(x, z + m) && !!G.floorAt(x, z - m);
    };
    const s = [ix(sx), iz(sz)], t = [ix(tx), iz(tz)];
    const key = (i: number, j: number) => j * W + i;
    const open: number[] = [key(s[0], s[1])];
    const gS = new Map<number, number>([[open[0], 0]]);
    const from = new Map<number, number>();
    const h = (k: number) => Math.hypot((k % W) - t[0], Math.floor(k / W) - t[1]);
    const fS = new Map<number, number>([[open[0], h(open[0])]]);
    const tk = key(t[0], t[1]);
    let iter = 0, bestK = open[0], bestH = h(open[0]);
    while (open.length && iter++ < 4000) {
      let bi = 0;
      for (let i = 1; i < open.length; i++) if ((fS.get(open[i]) ?? 1e9) < (fS.get(open[bi]) ?? 1e9)) bi = i;
      const cur = open.splice(bi, 1)[0];
      if (cur === tk) { bestK = cur; break; }
      const ci = cur % W, cj = Math.floor(cur / W);
      for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = ci + di, nj = cj + dj;
        if (!ok(ni, nj) && !(ni === t[0] && nj === t[1])) continue;
        if (di && dj && (!ok(ci + di, cj) || !ok(ci, cj + dj))) continue;
        const nk = key(ni, nj), g = (gS.get(cur) ?? 0) + (di && dj ? 1.414 : 1);
        if (g < (gS.get(nk) ?? 1e9)) {
          from.set(nk, cur); gS.set(nk, g); fS.set(nk, g + h(nk));
          if (!open.includes(nk)) open.push(nk);
          const hh = h(nk); if (hh < bestH) { bestH = hh; bestK = nk; }
        }
      }
    }
    const out: { x: number; z: number }[] = [];
    let k: number | undefined = bestK;
    while (k !== undefined && k !== key(s[0], s[1])) { out.unshift({ x: wx(k % W), z: wz(Math.floor(k / W)) }); k = from.get(k); }
    if (bestK === tk) out.push({ x: tx, z: tz });
    this.noRoute = bestK !== tk && Math.hypot(wx(bestK % W) - tx, wz(Math.floor(bestK / W)) - tz) > 0.6;
    return out;
  }
}
export type { Item };
