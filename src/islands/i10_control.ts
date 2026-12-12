/**
 * Island 10: the control tower (configuring DHCP on a router). Order tickets come out of the printer. Load a ticket
 * into a config machine, then feed it command blocks in a legal order: `ip dhcp pool` moves the prompt from (config)#
 * to (dhcp-config)#, then network / default-router / dns-server in any order. The finished config cartridge goes to
 * that network's router. Silver: `ip dhcp excluded-address` must come first (it is a global command). Gold: some
 * networks have no server: `interface g0/1` then `ip helper-address` (relay on the interface facing the clients).
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { deco } from '../core/art';
import { sfx } from '../core/audio';

type B = 'excl' | 'pool' | 'net' | 'gw' | 'dns' | 'intf' | 'helper';
const BLK: Record<B, { t: string; c: string }> = {
  excl: { t: 'excluded-address', c: '#ff8a7a' }, pool: { t: 'ip dhcp pool', c: '#ffc94a' }, net: { t: 'network', c: '#7fcf8a' },
  gw: { t: 'default-router', c: '#4c9be8' }, dns: { t: 'dns-server', c: '#b9a6ff' }, intf: { t: 'interface g0/1', c: '#8d97a6' }, helper: { t: 'ip helper-address', c: '#ff6b9a' },
};
const NETS = [
  { he: 'כיתה', n: 1, c: '#4c9be8' }, { he: 'ספרייה', n: 2, c: '#7fcf8a' }, { he: 'מעבדה', n: 3, c: '#ff8a5b' },
];
interface Ticket { id: number; net: number; excl: boolean; helper: boolean; t: number; max: number; done: B[]; mach: number; it: Item | null }

class Control implements IslandLogic {
  duration = 200;
  thresholds: [number, number, number] = [195, 360, 525];
  rulerAt: [number, number, number] = [-9.2, -3.8, 50];
  spawns: [number, number][] = [[-5, 1.5], [2, 1.5], [-2, 2.5], [5, 1.5]];
  printer!: Station; machines: Station[] = []; routers: Station[] = []; disp: Station[] = [];
  tickets: Ticket[] = [];
  nextId = 1; spawnT = 1;
  loaded: (Ticket | null)[] = [];
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [210, 375, 540];
    if (level === 2) this.thresholds = [210, 375, 540];
  }
  blocks(): B[] { return this.level === 0 ? ['pool', 'net', 'gw', 'dns'] : this.level === 1 ? ['excl', 'pool', 'net', 'gw', 'dns'] : ['excl', 'pool', 'net', 'gw', 'dns', 'intf', 'helper']; }
  setup() {
    const G = this.G;
    G.addFloor({ x: 0, z: 0, w: 20, d: 10, color: '#e6ebff' });
    this.printer = G.addStation(new Station('st_counter', -8.4, 1.6, 1.6, 1.2, '#6c8cff', 0.9));
    this.printer.setSign('🎫 הזמנות', '#6c8cff', '#fff', 1.9, 0.42); this.printer.cap = 3; this.printer.data.takeable = true;
    const bl = this.blocks();
    bl.forEach((k, i) => {
      const x = -6.6 + i * (13 / Math.max(1, bl.length - 1));
      const d = G.addStation(new Station('st_shelf', x, -4.3, 1.5, 0.8, BLK[k].c, 1.0));
      d.setSign(BLK[k].t, BLK[k].c, '#2a2036', 1.8, 0.36);
      d.take = () => this.block(k);
      this.disp.push(d);
    });
    const nm = this.level === 0 ? 1 : 2;
    for (let i = 0; i < nm; i++) {
      const m = G.addStation(new Station('st_machine', -3.2 + i * 4.4, 0.4, 1.8, 1.4, '#6c8cff', 1.1));
      m.data.takeable = true;
      m.accept = (it, p) => this.toMachine(i, it, p);
      this.machines.push(m); this.loaded.push(null);
      this.showPrompt(i, null);
    }
    NETS.forEach((N, i) => {
      const r = G.addStation(new Station('st_screen', 8.6, -3.0 + i * 3.0, 1.3, 1.3, N.c, 1.0));
      r.setSign(`📡 נתב ${N.he}`, N.c, '#fff', 2.1, 0.42);
      r.accept = (it, p) => this.toRouter(i, it, p);
      this.routers.push(r);
    });
    G.addDeco(deco('env_flag', '#6c8cff'), -9.4, 4.4, 0, 0);
    G.addDeco(deco('env_lamp'), 4.6, 4.4, 0, 0.3);
  }
  block(k: B): Item {
    const it = new Item('it_block', BLK[k].c, BLK[k].t);
    it.data.blk = k;
    return it;
  }
  newTicket(force?: Partial<Ticket>): Ticket | null {
    const G = this.G;
    if (this.printer.hold.length >= this.printer.cap && !force) return null;
    const net = force?.net ?? Math.floor(Math.random() * NETS.length);
    const helper = force?.helper ?? (this.level === 2 && Math.random() < 0.35);
    const excl = !helper && (force?.excl ?? (this.level >= 1 && Math.random() < 0.6));
    const max = (helper ? 60 : 80) * G.timeMul;
    const N = NETS[net];
    const it = new Item('it_scroll', N.c, `🎫 ${N.he}${helper ? ' · ממסר' : ''}`);
    it.data.ticket = this.nextId;
    G.addItem(it, this.printer.x, this.printer.z, this.printer.topY); G.rest(it, this.printer);
    const T: Ticket = { id: this.nextId++, net, excl, helper, t: max, max, done: [], mach: -1, it };
    this.tickets.push(T);
    sfx('pop');
    return T;
  }
  need(T: Ticket): B[] {
    if (T.helper) return ['intf', 'helper'];
    return [...(T.excl ? ['excl' as B] : []), 'pool', 'net', 'gw', 'dns'];
  }
  /** blocks that may come next */
  nextOk(T: Ticket): B[] {
    const left = this.need(T).filter((b) => !T.done.includes(b));
    if (!left.length) return [];
    if (T.helper || left[0] === 'excl' || left[0] === 'pool') return [left[0]];
    return left;
  }
  prompt(T: Ticket | null): string {
    if (!T) return 'Router(config)#';
    if (T.helper) return T.done.includes('intf') ? 'Router(config-if)#' : 'Router(config)#';
    return T.done.includes('pool') ? 'Router(dhcp-config)#' : 'Router(config)#';
  }
  showPrompt(i: number, T: Ticket | null) {
    const left = T ? this.need(T).length - T.done.length : 0;
    this.machines[i].setSign(T ? `${this.prompt(T)} · ${NETS[T.net].he} (${left})` : '⚙ הכניסו כרטיס הזמנה', T ? NETS[T.net].c : '#6c8cff', '#fff', 2.3, 0.4);
  }
  toMachine(i: number, it: Item, p: Player | null): boolean {
    const G = this.G, m = this.machines[i], at = new THREE.Vector3(m.x, 0, m.z);
    if (it.data.ticket) {
      const T = this.tickets.find((t) => t.id === it.data.ticket);
      if (!T || this.loaded[i]) { if (this.loaded[i]) G.bad(at, -1, 'המכונה תפוסה'); return false; }
      G.removeItem(it); T.it = null; T.mach = i; this.loaded[i] = T;
      this.showPrompt(i, T); sfx('stamp');
      G.emit('loaded', T);
      return true;
    }
    const k = it.data.blk as B | undefined;
    if (!k) return false;
    const T = this.loaded[i];
    if (!T) { G.bad(at, -1, 'קודם כרטיס הזמנה 🎫'); return false; }
    const ok = this.nextOk(T);
    if (!ok.includes(k)) {
      const why = !this.need(T).includes(k) ? (T.helper ? 'ברשת בלי שרת לא בונים pool: רק ממסר' : `${BLK[k].t} לא שייך להזמנה הזאת`)
        : k === 'excl' ? 'excluded-address חייב לבוא לפני ה-pool'
        : ok[0] === 'excl' ? 'קודם excluded-address: הוא פקודה במצב (config) הכללי'
        : ok[0] === 'pool' ? 'קודם ip dhcp pool: רק אחריו מגיעים ל-(dhcp-config)#'
        : ok[0] === 'intf' ? 'helper-address נכתב בתוך הממשק: קודם interface' : 'זה כבר נכתב';
      G.bad(at, -3, why);
      return false;
    }
    G.removeItem(it);
    T.done.push(k);
    G.addScore(5, at);
    const N = NETS[T.net];
    const line = k === 'excl' ? `ip dhcp excluded-address 10.0.${N.n}.1 10.0.${N.n}.10` : k === 'pool' ? `ip dhcp pool ${['CLASS', 'LIBRARY', 'LAB'][T.net]}` : k === 'net' ? `network 10.0.${N.n}.0 255.255.255.0`
      : k === 'gw' ? `default-router 10.0.${N.n}.1` : k === 'dns' ? 'dns-server 8.8.8.8' : k === 'intf' ? 'interface g0/1' : 'ip helper-address 10.0.9.5';
    G.popAt(line, new THREE.Vector3(m.x, 2.9, m.z));
    sfx('ok');
    if (p) p.delivered++;
    G.emit('line', k);
    if (this.nextOk(T).length === 0) {
      this.loaded[i] = null;
      const cfg = new Item('it_card', N.c, `⚙ ${N.he}: config`);
      cfg.data.cfg = T.id;
      G.addItem(cfg, m.x, m.z, m.topY); G.rest(cfg, m);
      G.popAt('✔ ההגדרה מוכנה: לנתב!', new THREE.Vector3(m.x, 3.4, m.z), '#2f8a3e');
    }
    this.showPrompt(i, this.loaded[i]);
    return true;
  }
  toRouter(r: number, it: Item, p: Player | null): boolean {
    const G = this.G, at = new THREE.Vector3(this.routers[r].x, 0, this.routers[r].z);
    if (!it.data.cfg) { if (it.data.blk || it.data.ticket) G.bad(at, -1, 'לנתב מביאים הגדרה גמורה ⚙'); return false; }
    const T = this.tickets.find((t) => t.id === it.data.cfg);
    if (!T) { G.removeItem(it); return true; }
    if (T.net !== r) { G.bad(at, -4, `זו ההגדרה של ${NETS[T.net].he}`); return false; }
    G.removeItem(it);
    this.tickets = this.tickets.filter((t) => t !== T);
    G.good(at, T.helper ? 22 : T.excl ? 30 : 25, T.helper ? '✔ הממסר פועל: DISCOVER עובר לשרת' : '✔ show ip dhcp binding: כתובות מחולקות');
    if (p) p.delivered++;
    G.emit('done', T);
    return true;
  }
  update(dt: number) {
    const G = this.G;
    if (G.tutorial) return;
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.newTicket(); this.spawnT = 14 / G.scaleK() * (0.8 + Math.random() * 0.4); }
    for (const T of this.tickets) {
      T.t -= dt;
      if (T.t <= 0) {
        G.bad(new THREE.Vector3(this.routers[T.net].x, 0, this.routers[T.net].z), -8, `${NETS[T.net].he}: ההזמנה פגה`);
        if (T.it && !T.it.dead) G.removeItem(T.it);
        for (const it of G.items) if (!it.dead && it.data.cfg === T.id) G.removeItem(it);
        const mi = this.loaded.indexOf(T);
        if (mi >= 0) { this.loaded[mi] = null; this.showPrompt(mi, null); }
      }
    }
    this.tickets = this.tickets.filter((t) => t.t > 0);
  }
  lost(it: Item) {
    if (it.data.ticket) { const T = this.tickets.find((t) => t.id === it.data.ticket); if (T) { this.tickets = this.tickets.filter((x) => x !== T); this.G.bad(it.pos.clone().setY(0), -5, 'כרטיס נפל'); } }
    else if (it.data.cfg) { const T = this.tickets.find((t) => t.id === it.data.cfg); if (T) { T.done = []; T.mach = -1; this.G.bad(it.pos.clone().setY(0), -6, 'ההגדרה נפלה: בונים מחדש'); const n = new Item('it_scroll', NETS[T.net].c, `🎫 ${NETS[T.net].he}${T.helper ? ' · ממסר' : ''}`); n.data.ticket = T.id; T.it = n; this.G.addItem(n, this.printer.x, this.printer.z, this.printer.topY); this.G.rest(n, this.printer); } }
  }
  orders(): OrderView[] {
    return this.tickets.slice().sort((a, b) => a.t - b.t).slice(0, 5).map((T) => {
      const N = NETS[T.net];
      const left = this.need(T).filter((b) => !T.done.includes(b)).map((b) => BLK[b].t);
      return { id: T.id, icon: T.helper ? '🔁' : '📡', text: `${N.he} 10.0.${N.n}.0/24`, sub: T.mach < 0 && T.done.length === 0 ? (T.helper ? 'בלי שרת: ממסר' : T.excl ? 'עם excluded-address' : 'pool רגיל') : left.length ? 'חסר: ' + left.join(', ') : '⚙ לנתב!', t: T.t, max: T.max, color: N.c };
    });
  }
  status() { return this.level === 0 ? 'כרטיס למכונה ← ip dhcp pool ← network, default-router, dns-server ← לנתב' : this.level === 1 ? 'excluded-address קודם (במצב config), ואז ה-pool' : '🔁 רשת בלי שרת: interface ואז ip helper-address'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    const free = (it: Item) => !it.dead && !it.holder && (!it.claim || it.claim === b);
    if (b.carry) {
      const it = b.carry;
      if (it.data.cfg) { const T = this.tickets.find((t) => t.id === it.data.cfg); return T ? { k: 'drop', st: this.routers[T.net] } : { k: 'floor', x: b.pos.x, z: b.pos.z }; }
      if (it.data.ticket) { const mi = this.loaded.findIndex((l) => !l); return mi >= 0 ? { k: 'drop', st: this.machines[mi] } : { k: 'goto', x: this.machines[0].x - 1.6, z: 2.2 }; }
      const k = it.data.blk as B;
      const mi = this.loaded.findIndex((T) => T && this.nextOk(T).includes(k));
      return mi >= 0 ? { k: 'drop', st: this.machines[mi] } : { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const cfg = G.items.find((i) => free(i) && i.data.cfg);
    if (cfg) return { k: 'pick', it: cfg };
    // blocks that other carriers are already bringing
    const carried = G.players.filter((p) => p !== b && p.carry?.data.blk).map((p) => p.carry!.data.blk as B);
    for (const p of G.players) { const g = p.bot?.goal; if (p !== b && g && g.k === 'take') { const i = this.disp.indexOf(g.st); if (i >= 0) carried.push(this.blocks()[i]); } }
    for (let mi = 0; mi < this.machines.length; mi++) {
      const T = this.loaded[mi];
      if (!T) continue;
      const want = this.nextOk(T).find((k) => !carried.includes(k));
      if (want) { const loose = G.items.find((i) => free(i) && !i.on && i.data.blk === want); if (loose) return { k: 'pick', it: loose }; return { k: 'take', st: this.disp[this.blocks().indexOf(want)] }; }
    }
    if (this.loaded.some((l) => !l) && !G.players.some((p) => p !== b && p.carry?.data.ticket)) {
      const t = G.items.find((i) => free(i) && i.data.ticket);
      if (t) return { k: 'pick', it: t };
    }
    const loose = G.items.find((i) => free(i) && !i.on && i.data.blk);
    if (loose && !this.loaded.some((T) => T && this.nextOk(T).includes(loose.data.blk as B))) return { k: 'goto', x: -1, z: 2.4 };
    return { k: 'goto', x: -1, z: 2.4 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let lines = 0, done = 0;
    G.on('line', () => lines++); G.on('done', () => done++);
    await T.say('אני המהנדסת הלפר, ממגדל הבקרה. כאן מגדירים שרת DHCP בתוך נתב, בפקודות. כל הזמנה היא רשת שצריכה לקבל כתובות.');
    const T1 = this.newTicket({ net: 0, excl: false, helper: false })!;
    await T.task('קחו את כרטיס ההזמנה 🎫 מהמדפסת והכניסו אותו למכונת ההגדרות ⚙.', () => T1.mach >= 0, () => (T1.it ? this.printer : this.machines[0]).obj.position.clone());
    await T.say('הפקודה הראשונה היא ip dhcp pool ושם: היא יוצרת מאגר כתובות ומעבירה אותנו למצב Router(dhcp-config)#.');
    await T.task('הביאו את הבלוק "ip dhcp pool" מהמדף והכניסו למכונה.', () => lines >= 1, () => this.disp[this.blocks().indexOf('pool')].obj.position.clone());
    await T.say('בתוך ה-pool: network (איזו רשת מחלקים), default-router (שער ברירת המחדל) ו-dns-server. הסדר ביניהם לא משנה.');
    await T.task('הכניסו network, default-router ו-dns-server, וקחו את ההגדרה המוכנה לנתב של הכיתה.', () => done >= 1, () => (lines >= 4 ? this.routers[0] : this.disp[1]).obj.position.clone());
    await T.ask({ q: 'איזו פקודה קובעת את שער ברירת המחדל שהלקוחות יקבלו?', a: ['default-router', 'network', 'dns-server', 'ip dhcp pool'], c: 0, e: 'default-router = כתובת הנתב שהלקוחות יוצאים דרכו.' });
    await T.say('כדי שהשרת לא יחלק כתובות שכבר תפוסות (כמו הנתב עצמו), כותבים ip dhcp excluded-address. זו פקודה במצב config הכללי, לפני ה-pool.');
    await T.say('ואם אין שרת DHCP ברשת? broadcast לא עובר נתב. על הממשק שפונה ללקוחות כותבים ip helper-address וכתובת השרת, והנתב מעביר את הבקשה. לבדיקה: show ip dhcp binding מציג מי קיבל איזו כתובת.');
    await T.ask({ q: 'איפה כותבים ip helper-address?', a: ['על הממשק שפונה ללקוחות', 'בתוך ה-pool', 'במחשב של הלקוח', 'בשרת ה-DNS'], c: 0, e: 'הממשק שמקבל את ה-broadcast של הלקוחות הוא זה שמעביר אותו לשרת.' });
    await T.say('למשמרת! שימו לב לסדר הפקודות ולשם הרשת בכל הזמנה.');
  }
}

export const island10: IslandDef = {
  n: 10, name: 'מגדל הבקרה', topic: 'הגדרת DHCP בנתב', punch: 'הרכבת פקודות בסדר הנכון',
  ruler: { model: 'ru_helper', name: 'המהנדסת הלפר', title: 'מהנדסת מגדל הבקרה', color: '#6c8cff' },
  music: 'machine', sky: ['#c8d2ff', '#f3f0ff'], color: '#6c8cff',
  levels: ['pool, network, default-router, dns-server', 'excluded-address לפני ה-pool', 'רשת בלי שרת: helper-address'],
  perk: 'work',
  card: { title: 'show ip dhcp binding', text: 'הפקודה מציגה טבלה: איזו כתובת IP ניתנה לאיזו כתובת MAC, ועד מתי החכירה. ככה בודקים שה-DHCP באמת עובד.' },
  quiz: [
    { q: 'איזו פקודה יוצרת מאגר כתובות DHCP בנתב?', a: ['ip dhcp pool', 'ip address', 'show ip dhcp binding', 'ip route'], c: 0 },
    { q: 'אחרי ip dhcp pool, הסמן (prompt) הופך ל:', a: ['Router(dhcp-config)#', 'Router(config-if)#', 'Router>', 'Router(config-router)#'], c: 0 },
    { q: 'הפקודה network בתוך ה-pool קובעת:', a: ['מאיזו רשת לחלק כתובות', 'את שער ברירת המחדל', 'את שרת ה-DNS', 'את שם הנתב'], c: 0 },
    { q: 'default-router ב-DHCP הוא:', a: ['שער ברירת המחדל של הלקוחות', 'שרת ה-DNS', 'הנתב של ספק האינטרנט', 'שם המאגר'], c: 0 },
    { q: 'למה כותבים ip dhcp excluded-address?', a: ['כדי לא לחלק כתובות שכבר בשימוש', 'כדי לחסום אתרים', 'כדי להגדיר DNS', 'כדי למחוק את ה-pool'], c: 0 },
    { q: 'כששרת ה-DHCP ברשת אחרת, מגדירים בנתב:', a: ['ip helper-address על הממשק של הלקוחות', 'dns-server', 'עוד pool', 'כלום, זה עובד לבד'], c: 0 },
    { q: 'איזו פקודה מציגה אילו כתובות חולקו ולמי?', a: ['show ip dhcp binding', 'show ip route', 'ip dhcp pool', 'show running-config dns'], c: 0 },
    { q: 'למה צריך helper-address?', a: ['כי נתבים לא מעבירים broadcast', 'כי DHCP מוצפן', 'כי אין מספיק כתובות', 'כי DNS לא עובד'], c: 0 },
  ],
  make: (G, level) => new Control(G, level),
};
