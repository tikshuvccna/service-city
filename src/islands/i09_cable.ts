/**
 * Island 9: the cable-car station (DHCP). Every cabin brings a new guest with no address. The guest shouts DISCOVER
 * (broadcast). Carry it to the DHCP server (port 67), work it into an OFFER, bring the OFFER back to the cabin (port 68),
 * the guest answers with a REQUEST, the server seals it with an ACK: D-O-R-A. Then the guest rides up into the city
 * with a leased address. A guest who waits too long gives up and takes 169.254.x.x (APIPA): no internet.
 * Silver: leases run out: RENEW requests and RELEASE cards come back from the city gate; the pool is small.
 * Gold: the server lives on another network: broadcasts do not cross the router, use the relay (ip helper-address).
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { deco } from '../core/art';
import { sfx } from '../core/audio';

type Kind = 'DISCOVER' | 'OFFER' | 'REQUEST' | 'ACK' | 'RENEW' | 'RACK' | 'RELEASE';
const KCOL: Record<Kind, string> = { DISCOVER: '#ff8a7a', OFFER: '#ffc94a', REQUEST: '#7fcf8a', ACK: '#4c9be8', RENEW: '#7fcf8a', RACK: '#4c9be8', RELEASE: '#b9a6ff' };
const TO_SERVER: Kind[] = ['DISCOVER', 'REQUEST', 'RENEW', 'RELEASE'];
const GUESTS = ['💻', '📱', '🎮', '📺', '🖨', '⌚'];
interface Guest { cab: number; icon: string; stage: 'D' | 'O' | 'R' | 'A'; ip: number; t: number; max: number }
interface Lease { ip: number; icon: string; t: number; max: number; asked: boolean }

class Cable implements IslandLogic {
  duration = 200;
  thresholds: [number, number, number] = [210, 385, 560];
  rulerAt: [number, number, number] = [-5.6, -4.3, 70];
  spawns: [number, number][] = [[-5, 0], [5.5, 1.2], [-5, 2], [5.5, -1.2]];
  cabins: Station[] = []; guests: (Guest | null)[] = [null, null, null]; cabT = [1, 4, 7];
  desk!: Station; tray!: Station; board!: Station; gate: Station | null = null;
  relayC: Station | null = null; relayS: Station | null = null;
  pool: number[] = []; leases: Lease[] = []; relT = 10;
  workT = 0;
  flying: { it: Item; from: Station; to: Station; t: number }[] = [];
  constructor(public G: Shift, public level: number) {
    const n = level === 0 ? 8 : 6;
    for (let i = 0; i < n; i++) this.pool.push(10 + i);
    if (level === 1) this.thresholds = [240, 430, 625];
    if (level === 2) this.thresholds = [225, 400, 575];
  }
  setup() {
    const G = this.G, gold = this.level === 2;
    G.addFloor({ x: -5.2, z: 0, w: 9, d: 10, color: '#dff6f1' });
    G.addFloor({ x: gold ? 7.0 : 6.0, z: 0, w: gold ? 6.5 : 7, d: 10, color: '#eef0ff' });
    if (gold) G.addFloor({ x: 1.4, z: 4.4, w: 5, d: 1.2, color: '#c99a6b' });
    else G.addFloor({ x: 0.9, z: 0, w: 3.9, d: 3, color: '#c99a6b' });
    [-3.4, 0, 3.4].forEach((z, i) => {
      const c = G.addStation(new Station('st_cablecar', -8.6, z, 1.6, 1.6, '#4cc3b5', 1.0));
      c.setSign(`🚡 תא ${i + 1} · 68`, '#4cc3b5', '#fff', 2.5, 0.4);
      c.data.takeable = true;
      c.accept = (it, p) => this.toCabin(i, it, p);
      this.cabins.push(c);
    });
    const sx = gold ? 7.6 : 6.6;
    this.desk = G.addStation(new Station('st_desk', sx, -0.8, 2.0, 1.2, '#6c8cff', 1.0));
    this.desk.setSign('🖥 שרת DHCP · 67', '#6c8cff', '#fff', 2.2, 0.42);
    this.desk.accept = (it) => this.toDesk(it);
    this.desk.canWork = () => this.nextJob() !== null;
    this.desk.work = (p, dt) => this.process(p, dt);
    this.tray = G.addStation(new Station('st_table', sx, 1.6, 2.0, 1.0, '#ffc94a', 0.9));
    this.tray.setSign('📤 תשובות', '#ffc94a', '#2a2036', 1.8, 0.4); this.tray.cap = 4;
    this.board = G.addStation(new Station('st_board', sx + 1.6, -3.8, 2.4, 0.6, '#6c8cff', 1.6));
    this.updateBoard();
    if (this.level >= 1) {
      this.gate = G.addStation(new Station('st_gate', -3.2, -4.2, 2.2, 0.9, '#7fcf8a', 1.0));
      this.gate.setSign('🏙 העיר: חידוש ושחרור', '#7fcf8a', '#2a2036', 2.3, 0.4);
      this.gate.data.takeable = true;
      this.gate.accept = (it, p) => this.toGate(it, p);
    }
    if (gold) {
      this.relayC = G.addStation(new Station('st_pipe', -1.7, -1.6, 1.1, 1.1, '#ff6b9a', 1.0));
      this.relayC.setSign('ממסר · helper-address', '#ff6b9a', '#fff', 2.3, 0.38);
      this.relayS = G.addStation(new Station('st_pipe', 4.3, -1.6, 1.1, 1.1, '#ff6b9a', 1.0));
      this.relayS.setSign('ממסר ↩ לקוחות', '#ff6b9a', '#fff', 2.3, 0.38);
      for (const r of [this.relayC, this.relayS]) { r.data.takeable = true; r.accept = (it, p) => this.toRelay(r, it, p); }
    }
    G.addDeco(deco('env_rail'), -9.6, 0, Math.PI / 2, 0);
    G.addDeco(deco('env_lamp'), -1.2, 4.4, 0, 0.3);
  }
  ipStr(n: number) { return n < 0 ? '169.254.7.3' : `192.168.1.${n}`; }
  updateBoard() { this.board.setSign(`מאגר: ${this.pool.length} כתובות פנויות`, this.pool.length ? '#6c8cff' : '#e5484d', '#fff', 2.4, 0.42); }
  card(kind: Kind, cab: number, ip: number): Item {
    const txt = kind === 'RACK' ? `ACK .${ip} 🏙` : kind === 'RENEW' ? `RENEW .${ip} 🏙` : kind === 'RELEASE' ? `RELEASE .${ip}` : kind === 'DISCOVER' ? `DISCOVER #${cab + 1}` : `${kind} .${ip} #${cab + 1}`;
    const it = new Item('it_card', KCOL[kind], txt);
    it.data.dhcp = kind; it.data.cab = cab; it.data.ip = ip;
    return it;
  }
  put(it: Item, st: Station) { this.G.addItem(it, st.x, st.z, st.topY); this.G.rest(it, st); }
  arrive(i: number) {
    const icon = GUESTS[Math.floor(Math.random() * GUESTS.length)];
    const max = 75 * this.G.timeMul;
    this.guests[i] = { cab: i, icon, stage: 'D', ip: 0, t: max, max };
    this.cabins[i].setSign(`🚡 תא ${i + 1} · ${icon} ?.?.?.?`, '#4cc3b5', '#fff', 2.5, 0.4);
    this.put(this.card('DISCOVER', i, 0), this.cabins[i]);
    this.G.popAt('📢 DISCOVER: יש פה שרת DHCP?', new THREE.Vector3(this.cabins[i].x, 2.6, this.cabins[i].z), '#ff6b5b');
    sfx('pop');
  }
  leave(i: number, ok: boolean) {
    const g = this.guests[i]!;
    for (const it of this.G.items) if (!it.dead && it.data.cab === i && (it.data.dhcp === 'DISCOVER' || it.data.dhcp === 'OFFER' || it.data.dhcp === 'REQUEST' || it.data.dhcp === 'ACK')) this.G.removeItem(it);
    if (ok && this.level >= 1) { const max = 46 * this.G.timeMul; this.leases.push({ ip: g.ip, icon: g.icon, t: max, max, asked: false }); }
    else if (ok) setTimeout(() => { if (!this.G.ended) { this.pool.push(g.ip); this.updateBoard(); } }, 25000);
    else if (g.ip > 0) { this.pool.push(g.ip); this.updateBoard(); }
    this.guests[i] = null; this.cabT[i] = 3 + Math.random() * 3;
    this.cabins[i].setSign(`🚡 תא ${i + 1} · 68`, '#4cc3b5', '#fff', 2.5, 0.4);
  }
  /** cards only reach the desk directly when the server is on the same network */
  toDesk(it: Item): boolean {
    const k = it.data.dhcp as Kind | undefined;
    if (!k) return false;
    if (!TO_SERVER.includes(k)) { this.G.bad(new THREE.Vector3(this.desk.x, 0, this.desk.z), -2, 'זו תשובה: היא הולכת ללקוח'); return false; }
    if (this.desk.hold.length >= 4) return false;
    this.G.rest(it, this.desk);
    return true;
  }
  nextJob(): Item | null {
    return this.desk.hold.find((it) => it.data.dhcp !== 'DISCOVER' || this.pool.length > 0) ?? null;
  }
  process(p: Player, dt: number) {
    const it = this.nextJob();
    if (!it) return;
    this.workT += dt * p.workMul; this.desk.progress = this.workT / 1.2;
    if (this.workT < 1.2) return;
    this.workT = 0; this.desk.progress = -1;
    const G = this.G, k = it.data.dhcp as Kind, cab = it.data.cab as number, at = new THREE.Vector3(this.desk.x, 0, this.desk.z);
    G.removeItem(it);
    const g = cab >= 0 ? this.guests[cab] : null;
    const emitOut = (c: Item) => { if (this.tray.hold.length >= this.tray.cap) G.addItem(c, this.tray.x - 1.3, this.tray.z, 0); else this.put(c, this.tray); };
    if (k === 'DISCOVER') {
      if (!g || g.stage !== 'D') { G.popAt('הלקוח כבר לא מחכה', at.clone().setY(2), '#8d97a6'); return; }
      const ip = this.pool.shift()!; g.ip = ip; g.stage = 'O';
      this.updateBoard();
      emitOut(this.card('OFFER', cab, ip));
      G.addScore(4, at); G.popAt(`OFFER: ${this.ipStr(ip)}`, at.clone().setY(2.3), '#c77d00');
    } else if (k === 'REQUEST') {
      if (!g || g.stage !== 'R') { G.popAt('הלקוח כבר לא מחכה', at.clone().setY(2), '#8d97a6'); return; }
      g.stage = 'A';
      emitOut(this.card('ACK', cab, g.ip));
      G.addScore(4, at); G.popAt('ACK ✔ שמרתי בטבלה', at.clone().setY(2.3), '#4c9be8');
    } else if (k === 'RENEW') {
      emitOut(this.card('RACK', -1, it.data.ip as number));
      G.addScore(4, at);
    } else if (k === 'RELEASE') {
      this.pool.push(it.data.ip as number); this.updateBoard();
      G.good(at, 10, `RELEASE: .${it.data.ip} חזרה למאגר`);
      if (p) p.delivered++;
    }
    sfx('stamp');
    G.emit('proc', k);
  }
  toCabin(i: number, it: Item, p: Player | null): boolean {
    const G = this.G, k = it.data.dhcp as Kind | undefined, g = this.guests[i];
    const at = new THREE.Vector3(this.cabins[i].x, 0, this.cabins[i].z);
    if (!k) return false;
    if (!g) { G.bad(at, -2, 'התא ריק'); return false; }
    if (it.data.cab !== i) { G.bad(at, -4, `זה לתא ${(it.data.cab as number) + 1}`); return false; }
    if (k === 'OFFER' && g.stage === 'O') {
      G.removeItem(it); g.stage = 'R';
      this.put(this.card('REQUEST', i, g.ip), this.cabins[i]);
      G.addScore(4, at); G.popAt(`REQUEST: אני רוצה את .${g.ip}`, at.clone().setY(2.6), '#2f8a3e');
      if (p) p.delivered++;
      G.emit('offerIn', i);
      return true;
    }
    if (k === 'ACK' && g.stage === 'A') {
      G.removeItem(it);
      G.good(at, 26, `${g.icon} קיבל ${this.ipStr(g.ip)} 🚡`);
      if (p) p.delivered++;
      this.leave(i, true);
      G.emit('leased', i);
      return true;
    }
    return false;
  }
  toGate(it: Item, p: Player | null): boolean {
    const k = it.data.dhcp as Kind | undefined;
    if (k !== 'RACK') return false;
    const L = this.leases.find((l) => l.ip === it.data.ip);
    this.G.removeItem(it);
    if (L) { L.t = L.max; L.asked = false; this.G.good(new THREE.Vector3(this.gate!.x, 0, this.gate!.z), 16, `🔄 החכירה של .${L.ip} חודשה`); if (p) p.delivered++; }
    return true;
  }
  toRelay(r: Station, it: Item, p: Player | null): boolean {
    const k = it.data.dhcp as Kind | undefined;
    if (!k) return false;
    const up = r === this.relayC;
    if (up !== TO_SERVER.includes(k)) { this.G.bad(new THREE.Vector3(r.x, 0, r.z), -2, up ? 'הממסר הזה שולח לשרת' : 'הממסר הזה מחזיר ללקוחות'); return false; }
    if (up && k === 'DISCOVER') this.G.popAt('broadcast ← unicast לשרת', new THREE.Vector3(r.x, 2.4, r.z), '#ff6b9a');
    this.G.rest(it, r);
    this.flying.push({ it, from: r, to: up ? this.desk : this.relayC!, t: 0 });
    sfx('whoosh');
    if (p) p.delivered++;
    return true;
  }
  update(dt: number) {
    const G = this.G;
    for (const f of this.flying) {
      f.t += dt / 1.3;
      if (f.it.dead || f.it.holder) { f.t = 9; continue; }
      const k = Math.min(1, f.t);
      f.it.pos.set(f.from.x + (f.to.x - f.from.x) * k, f.from.topY + Math.sin(k * Math.PI) * 2, f.from.z + (f.to.z - f.from.z) * k);
      if (k >= 1) {
        f.from.hold = f.from.hold.filter((h) => h !== f.it); f.it.on = null;
        if (f.to === this.desk) { if (!this.toDesk(f.it)) f.it.pos.set(this.desk.x - 1.4, 0, this.desk.z); }
        else G.rest(f.it, f.to);
        sfx('land');
      }
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    if (!G.tutorial) {
      for (let i = 0; i < 3; i++) {
        const g = this.guests[i];
        if (!g) { this.cabT[i] -= dt * G.scaleK(); if (this.cabT[i] <= 0) this.arrive(i); continue; }
        g.t -= dt;
        if (g.t <= 0) {
          G.bad(new THREE.Vector3(this.cabins[i].x, 0, this.cabins[i].z), -8, `${g.icon} לקח 169.254.x.x: אין אינטרנט 😕`);
          this.leave(i, false);
        }
      }
      for (const L of this.leases) {
        L.t -= dt;
        if (!L.asked && L.t < L.max / 2 && this.gate && this.gate.hold.length < 4) { L.asked = true; this.put(this.card('RENEW', -1, L.ip), this.gate); G.popAt(`${L.icon} .${L.ip}: חצי מזמן החכירה, מבקש חידוש`, new THREE.Vector3(this.gate.x, 2.6, this.gate.z), '#2f8a3e'); }
        if (L.t <= 0) {
          G.bad(new THREE.Vector3(this.gate!.x, 0, this.gate!.z), -6, `.${L.ip}: החכירה נגמרה, ${L.icon} התנתק`);
          for (const it of G.items) if (!it.dead && it.data.ip === L.ip && (it.data.dhcp === 'RENEW' || it.data.dhcp === 'RACK')) G.removeItem(it);
          this.pool.push(L.ip); this.updateBoard();
        }
      }
      this.leases = this.leases.filter((l) => l.t > 0);
      if (this.gate) {
        this.relT -= dt;
        if (this.relT <= 0 && this.leases.length > 1 && this.gate.hold.length < 4) {
          this.relT = 16 + Math.random() * 8;
          const L = this.leases.find((l) => !l.asked);
          if (L) { this.leases = this.leases.filter((x) => x !== L); this.put(this.card('RELEASE', -1, L.ip), this.gate); G.popAt(`${L.icon} יוצא מהעיר: RELEASE`, new THREE.Vector3(this.gate.x, 2.6, this.gate.z), '#8e6cff'); }
        }
      }
    }
    if (!G.players.some((p) => p.working === this.desk)) { this.workT = 0; this.desk.progress = -1; }
  }
  lost(it: Item) {
    const k = it.data.dhcp as Kind | undefined;
    if (!k) return;
    this.G.bad(it.pos.clone().setY(0), -3, `${k} נפל`);
    const cab = it.data.cab as number;
    const g = cab >= 0 ? this.guests[cab] : null;
    if (g) {
      // the client simply asks again (timeouts make DHCP clients retry)
      if (k === 'DISCOVER' || (k === 'OFFER' && g.stage === 'O')) { if (g.ip > 0) { this.pool.push(g.ip); this.updateBoard(); g.ip = 0; } g.stage = 'D'; this.put(this.card('DISCOVER', cab, 0), this.cabins[cab]); }
      else if (k === 'REQUEST' || k === 'ACK') { g.stage = 'R'; this.put(this.card('REQUEST', cab, g.ip), this.cabins[cab]); }
    }
    if (k === 'RENEW' || k === 'RACK') { const L = this.leases.find((l) => l.ip === it.data.ip); if (L) L.asked = false; }
    if (k === 'RELEASE') { this.pool.push(it.data.ip as number); this.updateBoard(); }
  }
  orders(): OrderView[] {
    const o: OrderView[] = [];
    this.guests.forEach((g, i) => { if (g) o.push({ id: 'g' + i, icon: g.icon, text: `תא ${i + 1}: ${'DORA'.split('').map((c) => (c === g.stage ? `[${c}]` : c)).join(' ')}`, sub: g.stage === 'D' ? 'DISCOVER לשרת' : g.stage === 'O' ? 'OFFER לתא' : g.stage === 'R' ? 'REQUEST לשרת' : 'ACK לתא', t: g.t, max: g.max, color: '#4cc3b5' }); });
    for (const L of this.leases.filter((l) => l.asked).slice(0, 3)) o.push({ id: 'l' + L.ip, icon: '🔄', text: `חידוש .${L.ip}`, sub: 'RENEW לשרת, ACK לשער', t: L.t, max: L.max, color: '#7fcf8a' });
    return o;
  }
  status() { return this.level === 0 ? 'D-O-R-A: DISCOVER ← OFFER ← REQUEST ← ACK · שרת 67, לקוח 68' : this.level === 1 ? `חכירות: חידוש בחצי הזמן, RELEASE מחזיר כתובת · מאגר: ${this.pool.length}` : 'השרת ברשת אחרת: broadcast לא עובר נתב. השתמשו בממסר (helper-address)'; }

  botGoal(b: Player): Goal | null {
    const G = this.G, gold = this.level === 2;
    const serverSide = b.pos.x > (gold ? 3.6 : 2.4);
    if (b.carry) {
      const k = b.carry.data.dhcp as Kind | undefined;
      if (!k) return { k: 'floor', x: b.pos.x, z: b.pos.z };
      if (TO_SERVER.includes(k)) return gold && !serverSide ? { k: 'drop', st: this.relayC! } : { k: 'drop', st: this.desk };
      if (gold && serverSide) return { k: 'drop', st: this.relayS! };
      if (k === 'RACK') return { k: 'drop', st: this.gate! };
      const cab = b.carry.data.cab as number;
      if (!this.guests[cab]) return { k: 'floor', x: b.pos.x, z: b.pos.z };
      return { k: 'drop', st: this.cabins[cab] };
    }
    const free = (it: Item) => !it.dead && !it.holder && (!it.claim || it.claim === b) && !this.flying.some((f) => f.it === it);
    const busy = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    const onSt = (sts: (Station | null)[], kinds: Kind[]) => G.items.find((i) => free(i) && i.on && sts.includes(i.on) && kinds.includes(i.data.dhcp as Kind));
    if (serverSide || !gold) {
      if (this.nextJob() && !busy(this.desk) && (serverSide || !G.players.some((p) => p !== b && p.pos.x > 2.4))) return { k: 'work', st: this.desk };
      const ans = onSt([this.tray], ['OFFER', 'ACK', 'RACK']);
      if (ans) return { k: 'pick', it: ans };
      const loose = G.items.find((i) => free(i) && !i.on && i.data.dhcp && (gold ? i.pos.x > 3.6 : true));
      if (loose) return { k: 'pick', it: loose };
      if (gold) return { k: 'goto', x: this.desk.x - 1.4, z: 0.6 };
    }
    const req = onSt([...this.cabins, this.gate, this.relayC], ['DISCOVER', 'REQUEST', 'RENEW', 'RELEASE', 'OFFER', 'ACK', 'RACK']);
    if (req) return { k: 'pick', it: req };
    const loose = G.items.find((i) => free(i) && !i.on && i.data.dhcp);
    if (loose) return { k: 'pick', it: loose };
    return { k: 'goto', x: serverSide ? this.desk.x - 1.4 : -5.4, z: 0.6 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let leased = 0;
    G.on('leased', () => leased++);
    await T.say('ברוכים הבאים לתחנת הרכבל! אני המלך דורה. כל מכשיר שמתחבר לרשת צריך כתובת IP, מסכת רשת, שער ברירת מחדל ושרת DNS. מי מחלק אותם? שרת DHCP.');
    await T.say('למכשיר חדש אין עדיין כתובת, אז הוא צועק לכולם (broadcast): "DISCOVER, יש פה שרת DHCP?". השרת מאזין בפורט 67, והלקוח בפורט 68.');
    this.arrive(0);
    await T.task('אורח הגיע לתא 1! קחו את ה-DISCOVER לשרת ה-DHCP 🖥 והחזיקו "עבודה" כדי לענות.', () => this.guests[0]?.stage !== 'D', () => this.desk.obj.position.clone());
    await T.say('השרת הציע כתובת פנויה מהמאגר: זה ה-OFFER. הביאו אותו ללקוח בתא 1.');
    await T.task('הביאו את ה-OFFER לתא 1.', () => this.guests[0]?.stage === 'R' || this.guests[0]?.stage === 'A' || leased > 0, () => (this.tray.hold.length ? this.cabins[0] : this.tray).obj.position.clone());
    await T.ask({ q: 'מה הסדר הנכון של DHCP?', a: ['Discover, Offer, Request, Ack', 'Request, Offer, Discover, Ack', 'Offer, Discover, Ack, Request', 'Ack, Request, Offer, Discover'], c: 0, e: 'D-O-R-A: מגלה, מציע, מבקש, מאשר.' });
    await T.task('הלקוח ענה REQUEST: "אני רוצה את הכתובת הזאת". קחו אותו לשרת, אשרו, והחזירו את ה-ACK לתא.', () => leased >= 1, () => this.desk.obj.position.clone());
    await T.say('הכתובת לא ניתנת לתמיד: זו חכירה (Lease). בחצי מזמן החכירה הלקוח מבקש חידוש, וכשהוא עוזב הוא משחרר (RELEASE) את הכתובת חזרה למאגר.');
    await T.ask({ q: 'מכשיר לא קיבל תשובה מ-DHCP ולקח לעצמו 169.254.x.x. איך קוראים לזה?', a: ['APIPA', 'NAT', 'DNS', 'ARP'], c: 0, e: 'APIPA: כתובת אוטומטית זמנית. איתה אין יציאה לאינטרנט.' });
    await T.say('בבית, הנתב הביתי הוא גם שרת ה-DHCP. קדימה למשמרת: אל תתנו לאורחים לחכות!');
  }
}

export const island9: IslandDef = {
  n: 9, name: 'תחנת הרכבל', topic: 'DHCP: DORA, חכירה, APIPA', punch: 'שליחויות הלוך-חזור',
  ruler: { model: 'ru_dora', name: 'המלך דורה', title: 'מארח תחנת הרכבל', color: '#4cc3b5' },
  music: 'cable', sky: ['#bfeee6', '#fff6da'], color: '#4cc3b5',
  levels: ['D-O-R-A לכל אורח', 'חכירות: חידוש ושחרור, מאגר קטן', 'שרת ברשת אחרת: ממסר'],
  perk: 'dash',
  card: { title: 'למה broadcast?', text: 'ללקוח חדש אין כתובת ואין לו מושג איפה השרת, לכן DISCOVER נשלח לכל הרשת. נתבים לא מעבירים broadcast, ולכן צריך ממסר (helper-address) כשהשרת ברשת אחרת.' },
  quiz: [
    { q: 'מה התפקיד של DHCP?', a: ['לחלק כתובות IP והגדרות רשת אוטומטית', 'לתרגם שמות לכתובות', 'לשלוח מיילים', 'להצפין דפים'], c: 0 },
    { q: 'מה הסדר הנכון של הודעות DHCP?', a: ['Discover, Offer, Request, Ack', 'Offer, Discover, Ack, Request', 'Request, Ack, Discover, Offer', 'Discover, Request, Offer, Ack'], c: 0 },
    { q: 'באיזה פורט מאזין שרת DHCP?', a: ['67', '68', '53', '80'], c: 0 },
    { q: 'לקוח DHCP משתמש בפורט:', a: ['68', '67', '25', '110'], c: 0 },
    { q: 'הודעת DISCOVER נשלחת כ:', a: ['broadcast לכל הרשת', 'הודעה ישירה לשרת', 'מייל', 'בקשת DNS'], c: 0 },
    { q: 'כתובת 169.254.x.x במחשב אומרת ש:', a: ['לא התקבלה תשובה משרת DHCP (APIPA)', 'הכול תקין', 'זו כתובת של אתר', 'זה שער ברירת המחדל'], c: 0 },
    { q: 'מתי לקוח מבקש לחדש את החכירה?', a: ['בחצי מזמן החכירה', 'רק כשהיא נגמרת', 'כל שנייה', 'אף פעם'], c: 0 },
    { q: 'ברשת ביתית, מי בדרך כלל שרת ה-DHCP?', a: ['הנתב הביתי', 'המדפסת', 'שרת DNS של גוגל', 'המחשב הראשון שנדלק'], c: 0 },
  ],
  make: (G, level) => new Cable(G, level),
};
