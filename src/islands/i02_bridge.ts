/**
 * Island 2: the handshake bridge (TCP connection setup). Client island and server island, a gap between.
 * The team performs SYN (client pad) -> SYN-ACK (server pad) -> ACK (client pad) on the beat; the bridge appears and
 * requests can cross. Silver: wind sometimes drops a SYN (resend it). Gold: close every connection with FIN before the
 * bridge times out, or it collapses.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView, type Floor } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, label, mesh, geo } from '../core/art';
import { sfx } from '../core/audio';

type Step = 'idle' | 'syn' | 'synack' | 'idle-wait' | 'synack2' | 'open' | 'fin' | 'finack';

class Bridge implements IslandLogic {
  duration = 180;
  thresholds: [number, number, number] = [210, 390, 570];
  rulerAt: [number, number, number] = [-9.4, -3.3, 45];
  spawns: [number, number][] = [[-6, 0], [6, 0], [-4.5, 1.5], [4.5, 1.5]];
  step: Step = 'idle';
  stepT = 0;
  beat = 0;           // 0..1 phase
  bpm = 66;
  open = 0;           // seconds the bridge stays
  bridge: Floor | null = null;
  bridgeMesh: THREE.Object3D | null = null;
  cPad!: Station; sPad!: Station;
  cRing!: THREE.Mesh; sRing!: THREE.Mesh;
  outbox!: Station; serverDesk!: Station; houses: Station[] = [];
  reqT = 3;
  flyer: { obj: THREE.Object3D; from: THREE.Vector3; to: THREE.Vector3; t: number; lost: boolean; then: () => void } | null = null;
  waitSynAck = 0;
  autoC = 0;
  shake = 0;
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [180, 330, 480];
    if (level === 2) this.thresholds = [190, 340, 490];
  }
  get solo() { return this.G.players.filter((p) => true).length < 2; }

  setup() {
    const G = this.G;
    G.addFloor({ x: -6, z: 0, w: 8, d: 9, color: '#cfe8b8' });
    G.addFloor({ x: 6, z: 0, w: 8, d: 9, color: '#e8d9f5' });
    this.cPad = G.addStation(new Station('st_pad', -2.9, 0, 1.4, 1.4, '#ff8a7a', 0.1));
    this.sPad = G.addStation(new Station('st_pad', 2.9, 0, 1.4, 1.4, '#7c6cf0', 0.1));
    this.cPad.solid = this.sPad.solid = false;
    this.cPad.setSign('לקוח', '#ff8a7a', '#fff', 1.3, 0.38);
    this.sPad.setSign('שרת', '#7c6cf0', '#fff', 1.3, 0.38);
    for (const pad of [this.cPad, this.sPad]) {
      pad.work = (p) => this.press(pad, p);
      const ring = mesh(new THREE.TorusGeometry(0.8, 0.06, 6, 30), '#ffffff', 0);
      ring.rotation.x = Math.PI / 2; ring.position.y = 0.15; pad.obj.add(ring);
      if (pad === this.cPad) this.cRing = ring; else this.sRing = ring;
    }
    // client side: request counter and two houses
    this.outbox = G.addStation(new Station('st_counter', -8.6, 2.5, 1.4, 1.0, '#ffc94a', 0.9));
    this.outbox.cap = 4; this.outbox.setSign('בקשות GET', '#ffc94a', '#2a2036', 1.9, 0.4);
    ['א', 'ב'].forEach((n, i) => {
      const h = G.addStation(new Station('st_house', -7.6 + i * 3, -3.4, 1.7, 1.3, i ? '#4cc3b5' : '#ff8a7a', 1.0));
      h.data.name = n; h.setSign('בית ' + n, '#ffffff', '#2a2036', 2.5, 0.4);
      h.accept = (it, p) => this.toHouse(h, it, p);
      this.houses.push(h);
    });
    // server side: desk makes pages from requests
    this.serverDesk = G.addStation(new Station('st_desk', 7.5, -2.2, 1.8, 1.0, '#7c6cf0', 0.9));
    this.serverDesk.setSign('שרת האתר', '#7c6cf0', '#fff', 2.0, 0.42);
    this.serverDesk.cap = 0;
    this.serverDesk.accept = (it, p) => this.toServer(it, p);
    const shelf = G.addStation(new Station('st_counter', 7.5, 2.6, 1.6, 1.0, '#b9a6ff', 0.9));
    shelf.cap = 4; shelf.setSign('דפים מוכנים', '#b9a6ff', '#2a2036', 1.9, 0.4);
    this.serverDesk.data.shelf = shelf;
    G.addDeco(deco('env_tree'), -9.4, 3.8, 0, 0.6);
    G.addDeco(deco('env_lamp'), 9.4, -3.8, 0, 0.3);
    G.addDeco(deco('env_flag', '#ff8a7a'), -2.2, -4, 0, 0.2);
    G.addDeco(deco('env_flag', '#7c6cf0'), 2.2, -4, 0, 0.2);
  }

  // ------------------------------------------------------------------ handshake
  onBeat() { const ph = this.beat; return ph < 0.18 || ph > 0.86; }
  press(pad: Station, p: Player) {
    const human = !p.bot;
    if (human && !p.pad?.workDown) return;
    if (!human) { if (!this.onBeat() || (p.bot as unknown as { pressCd?: number }).pressCd! > 0) return; (p.bot as unknown as { pressCd: number }).pressCd = 0.8; }
    const G = this.G, client = pad === this.cPad;
    const strict = this.level >= 1;
    const onBeat = this.onBeat();
    if (strict && !onBeat) { G.popAt('לא בקצב', pad.obj.position.clone().setY(1.2), '#e5484d'); sfx('bad'); return; }
    const bonus = onBeat ? 5 : 0;
    const at = pad.obj.position.clone();
    if (client && (this.step === 'idle' || (this.step === 'syn' && this.waitSynAck > 2.5))) {
      this.step = 'syn'; this.waitSynAck = 0;
      sfx('beat', 1); G.addScore(bonus, at); G.popAt('SYN', at.clone().setY(1.6), '#ff6b5b');
      const lost = this.level >= 1 && Math.random() < 0.3 && !G.tutorial;
      this.fly('SYN', '#ff8a7a', this.cPad, this.sPad, lost, () => { if (!lost) { this.step = 'synack'; G.emit('syn'); } });
      return;
    }
    if (!client && this.step === 'synack') {
      this.step = 'synack'; sfx('beat', 1.25); G.addScore(bonus, at); G.popAt('SYN-ACK', at.clone().setY(1.6), '#7c6cf0');
      this.step = 'idle-wait';
      this.fly('SYN-ACK', '#7c6cf0', this.sPad, this.cPad, false, () => { this.step = 'synack2'; G.emit('synack'); });
      return;
    }
    if (client && this.step === 'synack2') {
      sfx('beat', 1.5); G.addScore(bonus + 10, at); G.popAt('ACK', at.clone().setY(1.6), '#16a34a');
      this.fly('ACK', '#4cd964', this.cPad, this.sPad, false, () => { this.openBridge(); });
      this.step = 'idle-wait';
      return;
    }
    if (this.level === 2 && this.step === 'open' && client) {
      // closing: FIN from client, server answers ACK (we fold the server's FIN+ACK into one press)
      sfx('beat', 0.8); G.popAt('FIN', at.clone().setY(1.6), '#ff6b5b');
      this.step = 'fin';
      this.fly('FIN', '#ffc94a', this.cPad, this.sPad, false, () => { this.step = 'finack'; });
      return;
    }
    if (this.step === 'finack' && !client) {
      sfx('beat', 1.1); G.popAt('FIN-ACK', at.clone().setY(1.6), '#7c6cf0');
      this.fly('ACK', '#4cd964', this.sPad, this.cPad, false, () => { this.closeBridge(true); });
      this.step = 'idle-wait';
      return;
    }
    // wrong pad for this moment
    if (this.step === 'open') { G.popAt('החיבור כבר פתוח', at.clone().setY(1.4), '#2a2036'); return; }
    G.bad(at, -3, client ? 'עכשיו תור השרת' : 'קודם הלקוח שולח SYN');
  }
  fly(text: string, color: string, a: Station, b: Station, lost: boolean, then: () => void) {
    const obj = label(text, { bg: color, fg: '#fff', w: 256, h: 112, scale: 0.55 });
    this.G.scene.add(obj);
    this.flyer = { obj, from: a.obj.position.clone().setY(1.2), to: b.obj.position.clone().setY(1.2), t: 0, lost, then };
  }
  openBridge() {
    const G = this.G;
    if (this.bridge) return;
    this.bridge = G.addFloor({ x: 0, z: 0, w: 4.4, d: 2.2, color: '#d9b48a' });
    this.bridgeMesh = this.bridge.obj!;
    this.open = (this.level === 2 ? 22 : 26) * G.timeMul;
    this.step = 'open';
    sfx('open');
    G.popAt('🌉 חיבור פתוח!', new THREE.Vector3(0, 1.8, 0), '#16a34a');
    G.emit('connected');
  }
  closeBridge(clean: boolean) {
    const G = this.G;
    if (!this.bridge) return;
    G.removeFloor(this.bridge);
    this.bridge = null;
    this.step = 'idle';
    if (clean) { G.addScore(15, new THREE.Vector3(0, 0, 0)); G.popAt('סגירה מסודרת', new THREE.Vector3(0, 1.8, 0), '#16a34a'); sfx('ok'); }
    else if (this.level === 2) { G.bad(new THREE.Vector3(0, 0, 0), -20, 'הגשר קרס! צריך FIN'); sfx('splash'); }
    else G.popAt('החיבור נסגר', new THREE.Vector3(0, 1.8, 0), '#2a2036');
    G.emit('closed');
  }

  // ------------------------------------------------------------------ data
  newRequest() {
    if (this.outbox.hold.length >= this.outbox.cap) return null;
    const h = pick(this.houses);
    const it = new Item('it_letter', '#ffe9a8', 'GET ' + h.data.name);
    it.data.req = true; it.data.house = h; it.data.t = 45 * this.G.timeMul; it.data.max = it.data.t;
    this.G.addItem(it, this.outbox.x, this.outbox.z, this.outbox.topY);
    this.G.rest(it, this.outbox);
    return it;
  }
  toServer(it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.req) return false;
    if (it.pos.x < 0 && !this.bridge) { G.bad(it.pos.clone(), -5, 'אין חיבור!'); return false; }
    G.removeItem(it);
    G.good(new THREE.Vector3(this.serverDesk.x, 0, this.serverDesk.z), 10, 'הבקשה הגיעה');
    if (p) p.delivered++;
    const shelf = this.serverDesk.data.shelf as Station;
    setTimeout(() => {
      if (G.ended) return;
      const pg = new Item('it_page', '#ffffff', 'דף ' + (it.data.house as Station).data.name);
      pg.data.page = true; pg.data.house = it.data.house; pg.data.t = 45 * G.timeMul; pg.data.max = pg.data.t;
      G.addItem(pg, shelf.x, shelf.z, shelf.topY); G.rest(pg, shelf); sfx('pop');
    }, 1200);
    G.emit('served');
    return true;
  }
  toHouse(h: Station, it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.page) return false;
    if (it.data.house !== h) { G.bad(new THREE.Vector3(h.x, 0, h.z), -4, 'זה הדף של בית ' + (it.data.house as Station).data.name); return false; }
    G.removeItem(it);
    G.good(new THREE.Vector3(h.x, 0, h.z), 20, 'הדף הגיע!');
    if (p) p.delivered++;
    G.emit('page');
    return true;
  }

  update(dt: number) {
    const G = this.G;
    this.beat = (this.beat + dt * this.bpm / 60) % 1;
    const glow = this.onBeat() ? 1.25 : 1;
    this.cRing.scale.setScalar(glow); this.sRing.scale.setScalar(glow);
    const needC = this.step === 'idle' || this.step === 'synack2' || (this.level === 2 && this.step === 'open' && this.open < 8);
    const needS = this.step === 'synack' || this.step === 'finack';
    (this.cRing.material as THREE.MeshToonMaterial).color.set(needC ? '#ffc94a' : '#ffffff');
    (this.sRing.material as THREE.MeshToonMaterial).color.set(needS ? '#ffc94a' : '#ffffff');
    if (this.beat < dt * this.bpm / 60) sfx('tick');
    for (const p of G.players) if (p.bot) { const b = p.bot as unknown as { pressCd?: number }; if (b.pressCd) b.pressCd -= dt; }
    // flying message
    if (this.flyer) {
      const f = this.flyer;
      f.t += dt * 1.4;
      const pos = f.from.clone().lerp(f.to, Math.min(1, f.t));
      pos.y += Math.sin(Math.min(1, f.t) * Math.PI) * 1.4;
      if (f.lost && f.t > 0.5) { pos.y -= (f.t - 0.5) * 12; }
      f.obj.position.copy(pos);
      if (f.t >= 1) {
        G.scene.remove(f.obj);
        this.flyer = null;
        if (f.lost) { G.popAt('💨 ה-SYN נפל! שלחו שוב', new THREE.Vector3(0, 2, 0), '#e5484d'); sfx('splash'); }
        f.then();
      }
    }
    if (this.step === 'syn' && !this.flyer) this.waitSynAck += dt;
    // auto server when nobody can stand there (solo, or tutorial)
    if ((this.step === 'synack' || this.step === 'finack') && (G.tutorial || !G.players.some((p) => p.pos.x > 1.5))) {
      this.stepT += dt;
      if (this.stepT > 1.4 && this.onBeat()) { this.stepT = 0; const p = G.players[0]; const save = p.bot; this.serverAuto(); void save; }
    } else this.stepT = 0;
    // auto client when everybody is stranded on the server side with the bridge closed
    if (!this.bridge && (this.step === 'idle' || this.step === 'synack2') && !G.tutorial && !G.players.some((p) => p.pos.x < -1.5)) {
      this.autoC += dt;
      if (this.autoC > 2.5 && this.onBeat()) { this.autoC = 0; this.press(this.cPad, { bot: { pressCd: 0 } } as unknown as Player); }
    } else this.autoC = 0;
    // bridge timer
    if (this.bridge) {
      if (!G.tutorial) this.open -= dt;
      const shaking = this.open < 5;
      this.bridgeMesh!.position.y = shaking ? Math.sin(G.time * 40) * 0.04 : 0;
      if (this.open <= 0) this.closeBridge(this.level < 2);
    }
    if (!G.tutorial) {
      this.reqT -= dt;
      if (this.reqT <= 0) { this.newRequest(); this.reqT = 5.5 / G.scaleK() * (0.8 + Math.random() * 0.4); }
      for (const it of G.items) {
        if (it.dead || it.data.t === undefined || it.holder) continue;
        it.data.t = (it.data.t as number) - dt;
        if ((it.data.t as number) <= 0) { G.bad(it.pos.clone(), -8, 'הזמן נגמר'); G.removeItem(it); }
      }
    }
  }
  serverAuto() {
    const G = this.G;
    const at = this.sPad.obj.position.clone();
    if (this.step === 'synack') {
      G.popAt('SYN-ACK', at.clone().setY(1.6), '#7c6cf0'); sfx('beat', 1.25);
      this.step = 'idle-wait';
      this.fly('SYN-ACK', '#7c6cf0', this.sPad, this.cPad, false, () => { this.step = 'synack2'; G.emit('synack'); });
    } else if (this.step === 'finack') {
      G.popAt('FIN-ACK', at.clone().setY(1.6), '#7c6cf0');
      this.step = 'idle-wait';
      this.fly('ACK', '#4cd964', this.sPad, this.cPad, false, () => this.closeBridge(true));
    }
  }
  lost(it: Item) { if (it.data.req || it.data.page) this.G.bad(it.pos.clone().setY(0), -5, 'נפל לעננים'); }
  orders(): OrderView[] {
    const conn: OrderView = { id: 'c', icon: this.bridge ? '🌉' : '✋', text: this.bridge ? 'חיבור פתוח' : this.stepText(), t: this.bridge ? this.open : 1, max: this.bridge ? 26 : 1, color: this.bridge ? '#4cd964' : '#ffc94a' };
    const its = this.G.items.filter((i) => !i.dead && i.data.t !== undefined).sort((a, b) => (a.data.t as number) - (b.data.t as number)).slice(0, 6)
      .map((i) => ({ id: i.id, icon: i.data.req ? '✉' : '📄', text: i.text, t: i.data.t as number, max: i.data.max as number, color: i.data.req ? '#ffc94a' : '#b9a6ff' }));
    return [conn, ...its];
  }
  stepText() { const s = this.step as string; return s === 'idle' ? 'לקוח: SYN' : s === 'syn' ? 'מחכים ל-SYN-ACK' : s === 'synack' ? 'שרת: SYN-ACK' : s === 'synack2' ? 'לקוח: ACK' : s === 'fin' || s === 'finack' ? 'סוגרים: FIN' : '…'; }
  status() { return this.level === 0 ? 'SYN בלקוח · SYN-ACK בשרת · ACK בלקוח · ואז הגשר נפתח' : this.level === 1 ? 'לחצו בדיוק בקצב! לפעמים ה-SYN נופל ברוח: שלחו שוב' : 'לפני שהגשר נסגר: FIN בלקוח ו-ACK בשרת. בלי זה הוא קורס'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    const left = b.pos.x < 0;
    // pads first
    const needC = this.step === 'idle' || this.step === 'synack2' || (this.step === 'syn' && this.waitSynAck > 2.5) || (this.level === 2 && this.step === 'open' && this.open < 9);
    const needS = this.step === 'synack' || this.step === 'finack';
    const onPad = (pad: Station) => G.players.some((p) => p !== b && Math.hypot(p.pos.x - pad.x, p.pos.z - pad.z) < 1.2);
    if (needC && left && !b.carry && !onPad(this.cPad)) return { k: 'work', st: this.cPad };
    if (needS && !left && !b.carry && !onPad(this.sPad)) return { k: 'work', st: this.sPad };
    if (b.carry && !this.bridge && ((needC && left && !onPad(this.cPad)) || (needS && !left && !onPad(this.sPad)))) return { k: 'floor', x: b.pos.x, z: b.pos.z };
    if (b.carry) {
      const it = b.carry;
      if (it.data.req) { if (left && !this.bridge) return { k: 'goto', x: -4.5, z: 1.5 }; return { k: 'drop', st: this.serverDesk }; }
      if (it.data.page) { if (!left && !this.bridge) return { k: 'goto', x: 4.5, z: 1.5 }; return { k: 'drop', st: it.data.house as Station }; }
      return { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const mine = G.items.filter((i) => !i.dead && !i.holder && !i.flying && (!i.claim || i.claim === b) && (i.data.req || i.data.page) && (this.bridge || (i.pos.x < 0) === left));
    if (mine.length) { mine.sort((a, c) => a.pos.distanceTo(b.pos) - c.pos.distanceTo(b.pos)); return { k: 'pick', it: mine[0] }; }
    return { k: 'goto', x: left ? -4.5 : 4.5, z: left ? 1.8 : -1.5 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let served = 0, synack = 0;
    G.on('served', () => served++); G.on('synack', () => synack++);
    await T.say('שלום! אני המלך סינק, שומר הגשר. TCP הוא פרוטוקול אמין: לפני ששולחים מידע, הלקוח והשרת יוצרים חיבור.');
    await T.say('החיבור נוצר ב"לחיצת יד משולשת": הלקוח שולח SYN ("רוצה לדבר?"), השרת עונה SYN-ACK ("כן, ואתה?"), והלקוח מאשר ב-ACK ("מתחילים!").');
    await T.task('עמדו על המשטח של הלקוח (השמאלי) ולחצו "עבודה" כדי לשלוח SYN.', () => this.step !== 'idle', () => this.cPad.obj.position.clone());
    await T.task('השרת עונה SYN-ACK… חכו שהוא יגיע.', () => synack > 0 || !!this.bridge, () => this.sPad.obj.position.clone());
    await T.task('עכשיו ACK: לחצו "עבודה" שוב על משטח הלקוח.', () => !!this.bridge, () => this.cPad.obj.position.clone());
    await T.ask({ q: 'סדרו: מה הסדר הנכון בלחיצת היד המשולשת?', a: ['SYN, SYN-ACK, ACK', 'ACK, SYN, SYN-ACK', 'SYN, ACK, FIN', 'SYN-ACK, SYN, ACK'], c: 0, e: 'SYN מהלקוח, SYN-ACK מהשרת, ACK מהלקוח.' });
    this.newRequest();
    await T.task('הגשר פתוח! קחו בקשת GET מהדלפק הצהוב והביאו אותה לשרת האתר בצד השני.', () => served >= 1, () => this.outbox.obj.position.clone());
    await T.say('רק אחרי שהחיבור קיים עובר מידע. לכן TCP נקרא "מכוון חיבור". UDP לא עושה לחיצת יד בכלל: הוא פשוט שולח.');
    await T.ask({ q: 'למה TCP עושה לחיצת יד לפני שהוא שולח מידע?', a: ['כדי ליצור חיבור ולוודא ששני הצדדים מוכנים', 'כדי להצפין את המידע', 'כדי לבחור כתובת IP', 'כדי לדחוס את הקבצים'], c: 0, e: 'לחיצת היד יוצרת חיבור: שני הצדדים יודעים שהשני מוכן לקבל.' });
    await T.say('וכשמסיימים? סוגרים את החיבור בהודעות FIN, כל צד בתורו, ועונים עליהן ב-ACK. ככה אף צד לא נשאר מחכה.');
    await T.ask({ q: 'באיזה סוג הודעות סוגרים קשר TCP?', a: ['FIN', 'SYN', 'GET', 'PING'], c: 0, e: 'FIN סוגר את החיבור, וכל צד מאשר ב-ACK.' });
    await T.say('במשמרת: הטבעות נדלקות בקצב. לחיצה בדיוק כשהטבעת גדלה נותנת בונוס, ובכסף ובזהב היא חובה. צוות אחד בצד הלקוח, צוות אחד בצד השרת. יאללה!');
  }
}

export const island2: IslandDef = {
  n: 2, name: 'גשר לחיצת היד', topic: 'TCP: לחיצת יד משולשת', punch: 'קצב ותזמון משני הצדדים',
  ruler: { model: 'ru_sync', name: 'המלך סינק', title: 'שומר הגשר', color: '#e5484d' },
  music: 'bridge', sky: ['#a8d8f5', '#ffd9cf'], color: '#ff8a7a',
  levels: ['לחיצת יד בסדר הנכון', 'חובה לחוץ בקצב, ולפעמים SYN נופל ברוח', 'גם סגירה מסודרת ב-FIN, אחרת הגשר קורס'],
  perk: 'throw',
  card: { title: 'שלוש פעמים, לא שתיים', text: 'למה שלוש הודעות? כדי ששני הצדדים יידעו שגם השני שומע אותם: SYN, SYN-ACK, ACK. אחרי זה מתחיל המידע.' },
  quiz: [
    { q: 'מה הסדר הנכון בלחיצת היד המשולשת?', a: ['SYN, SYN-ACK, ACK', 'ACK, SYN, SYN-ACK', 'SYN, ACK, FIN', 'FIN, SYN, ACK'], c: 0 },
    { q: 'מי שולח את ההודעה הראשונה, SYN?', a: ['הלקוח', 'השרת', 'הנתב', 'שרת ה-DNS'], c: 0 },
    { q: 'מה השרת עונה ל-SYN?', a: ['SYN-ACK', 'FIN', 'ACK בלבד', 'GET'], c: 0 },
    { q: 'באיזה סוג הודעות סוגרים קשר TCP?', a: ['FIN', 'SYN', 'GET', 'ARP'], c: 0 },
    { q: 'איזה פרוטוקול עושה לחיצת יד לפני שליחת מידע?', a: ['TCP', 'UDP', 'שניהם', 'אף אחד מהם'], c: 0 },
    { q: 'איזה פרוטוקול תעבורה מוודא שכל המידע הגיע?', a: ['TCP', 'UDP', 'IP', 'ARP'], c: 0 },
    { q: 'TCP נקרא פרוטוקול "מכוון חיבור" כי:', a: ['הוא יוצר חיבור לפני ששולח מידע', 'הוא עובד רק בכבל', 'הוא מחבר שני מתגים', 'הוא לא שולח אישורים'], c: 0 },
    { q: 'UDP מוודא שכל מקטע הגיע ליעד.', a: ['לא נכון', 'נכון'], c: 0 },
    { q: 'גלישה לאתר (HTTP) עוברת מעל:', a: ['TCP', 'UDP', 'ICMP', 'ARP'], c: 0 },
    { q: 'באיזו שכבה במודל TCP/IP עובדים TCP ו-UDP?', a: ['שכבת התעבורה', 'שכבת היישום', 'השכבה הפיזית', 'שכבת הרשת'], c: 0 },
  ],
  make: (G, level) => new Bridge(G, level),
};
