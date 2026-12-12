/**
 * Island 6: the avenue of pages (HTTP / HTTPS, client-server, Telnet / SSH). Browser houses request pages; the team
 * builds them from parts at the build table, locks the secure ones at the padlock station, and delivers them while
 * "the Curious" wanders the avenue reading every open page. Dash bumps him away.
 * Silver: he is faster. Gold: requests name only what the page is for; decide yourselves what needs a lock.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, figure, label, type Figure } from '../core/art';
import { sfx } from '../core/audio';

interface Req { id: number; house: Station; parts: string[]; secure: boolean; what: string; t: number; max: number; done?: boolean }
const PURPOSES = [
  { what: 'כניסה לבנק', secure: true }, { what: 'קנייה באשראי', secure: true }, { what: 'סיסמה למייל', secure: true }, { what: 'ניהול נתב (SSH)', secure: true }, { what: 'ציונים אישיים', secure: true },
  { what: 'מזג אוויר', secure: false }, { what: 'חדשות', secure: false }, { what: 'מתכון', secure: false }, { what: 'לוח זמנים', secure: false },
];

class Avenue implements IslandLogic {
  duration = 185;
  thresholds: [number, number, number] = [155, 285, 420];
  rulerAt: [number, number, number] = [9.0, 0.2, -90];
  spawns: [number, number][] = [[-2, 0.5], [2, 0.5], [0, 1.5], [4, 1.5]];
  table!: Station; lock!: Station; houses: Station[] = []; disp: Station[] = [];
  reqs: Req[] = [];
  nextId = 1; reqT = 2;
  cur!: Figure; curPos = new THREE.Vector3(0, 0, 0.5); curTarget = new THREE.Vector3(); curStun = 0; curSpeed = 1.6;
  buildT = 0; lockT = 0;
  constructor(public G: Shift, public level: number) {
    if (level === 1) { this.curSpeed = 2.3; this.thresholds = [165, 295, 430]; }
    if (level === 2) { this.curSpeed = 2.0; this.thresholds = [165, 295, 430]; }
  }
  setup() {
    const G = this.G;
    G.addFloor({ x: 0, z: 0, w: 19, d: 9.6, color: '#dff4ee' });
    const parts: [string, string, string][] = [['text', '📝 טקסט', '#ffffff'], ['image', '🖼 תמונה', '#ffc94a'], ['style', '🎨 עיצוב', '#ff9ad5']];
    parts.forEach(([id, name, color], i) => {
      const d = G.addStation(new Station('st_counter', -8.4, -3.2 + i * 2.1, 1.2, 1.2, color, 0.9));
      d.setSign(name, color, '#2a2036', 1.9, 0.4);
      d.take = () => { const it = new Item('it_part', color, name.split(' ')[0]); it.data.part = id; sfx('pick'); return it; };
      d.data.part = id;
      this.disp.push(d);
    });
    this.table = G.addStation(new Station('st_table', -3.2, -2.6, 3.0, 1.2, '#16b3a3', 0.85));
    this.table.setSign('🛠 בניית דף', '#16b3a3', '#fff', 1.9, 0.42);
    this.table.cap = 4;
    this.table.work = (p, dt) => this.build(p, dt);
    this.table.canWork = () => this.table.hold.some((h) => h.data.part);
    this.lock = G.addStation(new Station('st_lock', 3.4, -2.8, 1.3, 1.3, '#ffc94a', 1.0));
    this.lock.setSign('🔒 הצפנה HTTPS', '#ffc94a', '#2a2036', 2.2, 0.42);
    this.lock.cap = 1;
    this.lock.work = (p, dt) => this.doLock(p, dt);
    this.lock.canWork = () => this.lock.hold.some((h) => h.data.page && !h.data.locked);
    ['א', 'ב', 'ג'].forEach((n, i) => {
      const h = G.addStation(new Station('st_house', -3 + i * 4.2, 3.7, 1.8, 1.3, ['#ff8a7a', '#4cc3b5', '#b9a6ff'][i], 1.0));
      h.data.name = n; h.setSign('🖥 דפדפן ' + n, '#ffffff', '#2a2036', 2.5, 0.42);
      h.accept = (it, p) => this.deliver(h, it, p);
      this.houses.push(h);
    });
    const srv = label('🗄 שרת האתר', { bg: '#16b3a3', fg: '#fff', w: 320, h: 96, scale: 0.45 });
    srv.position.set(-5.8, 3.2, -4.3); G.scene.add(srv);
    G.addDeco(deco('env_lamp'), 8.8, -4, 0, 0.3);
    G.addDeco(deco('env_tree'), 8.6, 3.8, 0, 0.6);
    this.cur = figure('ru_raashan', '#9a8fb5');
    this.cur.root.scale.setScalar(0.8);
    G.scene.add(this.cur.root);
    const tag = label('הסקרן 👀', { bg: '#9a8fb5', fg: '#fff', w: 256, h: 96, scale: 0.36 });
    tag.position.y = 1.9; this.cur.root.add(tag);
    this.curTarget.set(2, 0, 1);
  }
  newReq(force?: Partial<Req>) {
    if (this.reqs.length >= 5 && !force) return;
    const L = this.level;
    const house = force?.house ?? pick(this.houses);
    const pp = pick(PURPOSES);
    const secure = force?.secure ?? (L === 2 ? pp.secure : Math.random() < 0.45);
    const parts = force?.parts ?? (Math.random() < 0.5 ? ['text'] : Math.random() < 0.6 ? ['text', 'image'] : ['text', 'image', 'style']);
    const max = 55 * this.G.timeMul;
    const r: Req = { id: this.nextId++, house, parts, secure, what: L === 2 ? pp.what : secure ? 'HTTPS' : 'HTTP', t: max, max };
    this.reqs.push(r);
    sfx('pop');
    return r;
  }
  partsIcon(p: string[]) { return p.map((x) => (x === 'text' ? '📝' : x === 'image' ? '🖼' : '🎨')).join(''); }
  build(p: Player, dt: number) {
    this.buildT += dt; this.table.progress = this.buildT / 1.1;
    if (this.buildT < 1.1) return;
    this.buildT = 0; this.table.progress = -1;
    const G = this.G;
    const have = this.table.hold.filter((h) => h.data.part).map((h) => h.data.part as string);
    // the oldest request whose parts are all on the table
    const r = this.reqs.find((q) => !q.done && q.parts.every((x) => have.includes(x)) && q.parts.length === have.length) ?? this.reqs.find((q) => !q.done && q.parts.every((x) => have.includes(x)));
    if (!r) { G.bad(new THREE.Vector3(this.table.x, 0, this.table.z), -3, 'אין בקשה שמתאימה לחלקים האלה'); return; }
    for (const x of r.parts) { const it = this.table.hold.find((h) => h.data.part === x); if (it) G.removeItem(it); }
    r.done = true;
    const pg = new Item('it_page', '#ffffff', `${this.partsIcon(r.parts)} ${r.house.data.name}`);
    pg.data.page = true; pg.data.req = r.id;
    G.addItem(pg, this.table.x, this.table.z, this.table.topY); G.rest(pg, this.table);
    G.addScore(6, new THREE.Vector3(this.table.x, 0, this.table.z)); sfx('ok');
    G.emit('built');
    void p;
  }
  doLock(p: Player, dt: number) {
    this.lockT += dt; this.lock.progress = this.lockT / 0.9;
    if (this.lockT < 0.9) return;
    this.lockT = 0; this.lock.progress = -1;
    const pg = this.lock.hold.find((h) => h.data.page && !h.data.locked);
    if (!pg) return;
    pg.data.locked = true; pg.setText('🔒 ' + pg.text, '#ffe9a8');
    sfx('stamp'); this.G.addScore(4, new THREE.Vector3(this.lock.x, 0, this.lock.z));
    this.G.emit('locked');
    void p;
  }
  deliver(h: Station, it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.page) return false;
    const r = this.reqs.find((q) => q.id === it.data.req);
    const at = new THREE.Vector3(h.x, 0, h.z);
    if (!r) { G.removeItem(it); G.bad(at, -2, 'הבקשה כבר פגה'); return true; }
    if (r.house !== h) { G.bad(at, -3, 'הדף של דפדפן ' + r.house.data.name); return false; }
    G.removeItem(it);
    this.reqs = this.reqs.filter((q) => q !== r);
    if (r.secure && !it.data.locked) G.bad(at, -10, '⚠ מידע רגיש נשלח גלוי!');
    else if (!r.secure && it.data.locked) G.good(at, 16, 'הגיע (לא היה חובה לנעול)');
    else G.good(at, 25, r.secure ? '🔒 הגיע מוצפן!' : 'הדף הגיע!');
    if (p) p.delivered++;
    G.emit('delivered');
    return true;
  }
  update(dt: number) {
    const G = this.G;
    if (!G.tutorial) {
      this.reqT -= dt;
      if (this.reqT <= 0) { this.newReq(); this.reqT = 8 / G.scaleK() * (0.8 + Math.random() * 0.4); }
      for (const r of this.reqs) { r.t -= dt; if (r.t <= 0) { G.bad(new THREE.Vector3(r.house.x, 0, r.house.z), -8, 'הדף לא הגיע בזמן'); for (const it of G.items) if (it.data.req === r.id) G.removeItem(it); } }
      this.reqs = this.reqs.filter((r) => r.t > 0);
    }
    // the Curious
    const c = this.cur;
    if (this.curStun > 0) { this.curStun -= dt; c.root.rotation.z = Math.sin(G.time * 20) * 0.2; }
    else {
      c.root.rotation.z = 0;
      // chase the nearest carrier of an open page, else wander
      const prey = G.players.filter((p) => p.carry?.data.page && !p.carry.data.locked).sort((a, b) => a.pos.distanceTo(this.curPos) - b.pos.distanceTo(this.curPos))[0];
      if (prey && prey.pos.distanceTo(this.curPos) < 6) this.curTarget.copy(prey.pos);
      else if (this.curPos.distanceTo(this.curTarget) < 0.4) this.curTarget.set((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 5);
      const d = this.curTarget.clone().sub(this.curPos); d.y = 0;
      if (d.length() > 0.05) { d.normalize(); const nx = this.curPos.x + d.x * this.curSpeed * dt, nz = this.curPos.z + d.z * this.curSpeed * dt; if (!G.solidAt(nx, nz, 0.35)) { this.curPos.x = nx; this.curPos.z = nz; } else this.curTarget.set((Math.random() - 0.5) * 14, 0, (Math.random() - 0.5) * 5); c.root.rotation.y = Math.atan2(-d.z, d.x) - Math.PI / 2 + Math.PI; }
      // read open pages
      for (const p of G.players) {
        if (!p.carry?.data.page || p.carry.data.locked || p.carry.data.read) continue;
        if (p.pos.distanceTo(this.curPos) < 0.95) {
          const r = this.reqs.find((q) => q.id === p.carry!.data.req);
          p.carry.data.read = true;
          if (r?.secure && !G.tutorial) { G.bad(p.pos.clone(), -12, '👀 הסקרן קרא מידע רגיש!'); }
          else G.popAt('👀 קרא… (זה דף ציבורי)', p.pos.clone().setY(2.2), '#8d97a6');
          sfx('alarm');
        }
        if (p.dashT > 0 && p.pos.distanceTo(this.curPos) < 1.2) {
          this.curStun = 2.5; sfx('bump');
          const push = this.curPos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(1.6);
          if (!G.solidAt(this.curPos.x + push.x, this.curPos.z + push.z, 0.35) && G.floorAt(this.curPos.x + push.x, this.curPos.z + push.z)) this.curPos.add(push);
          G.popAt('💫', this.curPos.clone().setY(2), '#2a2036');
          G.emit('bumped');
        }
      }
    }
    c.root.position.copy(this.curPos);
    c.root.position.y = Math.abs(Math.sin(G.time * 5)) * 0.08;
    if (!G.players.some((p) => p.working === this.table)) { this.buildT = 0; this.table.progress = -1; }
    if (!G.players.some((p) => p.working === this.lock)) { this.lockT = 0; this.lock.progress = -1; }
  }
  lost(it: Item) { if (it.data.page) this.G.bad(it.pos.clone().setY(0), -5, 'הדף נפל'); }
  orders(): OrderView[] {
    return this.reqs.slice().sort((a, b) => a.t - b.t).slice(0, 6).map((r) => ({
      id: r.id, icon: r.secure && this.level < 2 ? '🔒' : '🌐', text: `${this.partsIcon(r.parts)} ← ${r.house.data.name}`, sub: this.level === 2 ? r.what : r.secure ? 'HTTPS · 443' : 'HTTP · 80', t: r.t, max: r.max, color: r.secure && this.level < 2 ? '#ffc94a' : '#16b3a3',
    }));
  }
  status() { return this.level === 0 ? 'חלקים ← 🛠 בנייה (עבודה) ← 🔒 אם HTTPS ← לדפדפן · דאש מרחיק את הסקרן' : this.level === 1 ? 'הסקרן מהיר יותר! שמרו על דפים פתוחים רחוק ממנו' : 'רק המטרה כתובה: אתם מחליטים מה חייב הצפנה'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    if (b.carry) {
      const it = b.carry;
      if (it.data.part) return { k: 'drop', st: this.table };
      if (it.data.page) {
        const r = this.reqs.find((q) => q.id === it.data.req);
        if (!r) return { k: 'floor', x: b.pos.x, z: b.pos.z };
        if (r.secure && !it.data.locked) return this.lock.hold.length ? { k: 'goto', x: this.lock.x - 1.2, z: this.lock.z + 1 } : { k: 'drop', st: this.lock };
        return { k: 'drop', st: r.house };
      }
      return { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const busy = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    if (this.lock.canWork!(b) && !busy(this.lock)) return { k: 'work', st: this.lock };
    const locked = this.lock.hold.find((h) => h.data.locked && (!h.claim || h.claim === b));
    if (locked) return { k: 'pick', it: locked };
    const page = this.table.hold.find((h) => h.data.page && (!h.claim || h.claim === b));
    if (page) return { k: 'pick', it: page };
    const loose = G.items.find((i) => !i.dead && !i.holder && !i.flying && !i.on && (i.data.page || i.data.part) && (!i.claim || i.claim === b));
    if (loose) return { k: 'pick', it: loose };
    // what parts are still needed for the oldest open request?
    const have = this.table.hold.filter((h) => h.data.part).map((h) => h.data.part as string);
    const carrying = G.players.filter((p) => p.carry?.data.part).map((p) => p.carry!.data.part as string);
    const r = this.reqs.find((q) => !q.done);
    if (r) {
      const need = r.parts.find((x) => have.filter((h) => h === x).length + carrying.filter((c) => c === x).length < 1);
      if (need) return { k: 'take', st: this.disp.find((d) => d.data.part === need)! };
      if (r.parts.every((x) => have.includes(x)) && !busy(this.table)) return { k: 'work', st: this.table };
    }
    return { k: 'goto', x: 0, z: 0.5 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let built = 0, delivered = 0, locked = 0;
    G.on('built', () => built++); G.on('delivered', () => delivered++); G.on('locked', () => locked++);
    await T.say('שלום! אני המלכה הייפר. בשדרה שלי בונים דפי אינטרנט. הדפדפן שלכם הוא הלקוח (Client): הוא מבקש דף, והשרת שולח אותו בפרוטוקול HTTP, בפורט 80.');
    this.newReq({ house: this.houses[0], parts: ['text'], secure: false });
    await T.task('דפדפן א ביקש דף. קחו 📝 טקסט מהדוכן והניחו על שולחן הבנייה 🛠.', () => built >= 1 || delivered >= 1 || this.table.hold.some((h) => h.data.part), () => this.disp[0].obj.position.clone());
    await T.task('החזיקו "עבודה" ליד השולחן כדי לבנות את הדף.', () => built >= 1, () => this.table.obj.position.clone());
    await T.task('הביאו את הדף לדפדפן א.', () => delivered >= 1, () => this.houses[0].obj.position.clone());
    await T.ask({ q: 'הדפדפן במחשב שלכם הוא:', a: ['לקוח (Client)', 'שרת (Server)', 'נתב', 'מתג'], c: 0, e: 'הדפדפן מבקש, השרת עונה: מודל לקוח-שרת.' });
    await T.say('ראיתם את הסקרן? ב-HTTP הכול גלוי: כל מי שבדרך יכול לקרוא את הדף. לכן אתרים רגישים עובדים ב-HTTPS, בפורט 443: הדף מוצפן ונעול.');
    this.newReq({ house: this.houses[1], parts: ['text'], secure: true });
    await T.task('דפדפן ב רוצה להיכנס לבנק (HTTPS). בנו דף, הניחו אותו במנעול 🔒 והחזיקו "עבודה" כדי להצפין.', () => locked >= 1, () => this.lock.obj.position.clone());
    await T.task('עכשיו הביאו את הדף הנעול לדפדפן ב. הסקרן לא יכול לקרוא אותו!', () => delivered >= 2, () => this.houses[1].obj.position.clone());
    await T.ask({ q: 'למה משתמשים ב-HTTPS באתר של בנק?', a: ['כדי שהמידע יעבור מוצפן', 'כי זה מהיר יותר', 'כי אין צורך ב-DNS', 'כדי שהאתר יהיה צבעוני'], c: 0, e: 'HTTPS מצפין: גם מי שתופס את המידע בדרך לא יכול לקרוא אותו.' });
    await T.say('אותו רעיון בניהול נתבים מרחוק: Telnet (פורט 23) שולח הכול גלוי, גם את הסיסמה. SSH (פורט 22) מצפין. לכן מנהלי רשת עובדים ב-SSH.');
    await T.ask({ q: 'באיזה פורט עובד SSH?', a: ['22', '23', '80', '443'], c: 0, e: 'SSH 22 (מוצפן). Telnet 23 (גלוי).' });
    await T.say('במשמרת: בונים, נועלים מה שרגיש, ומשלוחים מהירים. הסקרן מתקרב? דאש מרחיק אותו! קדימה!');
  }
}

export const island6: IslandDef = {
  n: 6, name: 'שדרת הדפים', topic: 'HTTP, HTTPS, Telnet ו-SSH', punch: 'בנייה והגנה',
  ruler: { model: 'ru_hyper', name: 'המלכה הייפר', title: 'מלכת הרשת', color: '#0f8f80' },
  music: 'avenue', sky: ['#9fe0d8', '#fff1d6'], color: '#16b3a3',
  levels: ['בונים, נועלים HTTPS, מגישים', 'הסקרן מהיר יותר', 'רק המטרה כתובה: מה צריך הצפנה?'],
  perk: 'throw',
  card: { title: 'המנעול בדפדפן', text: 'הסמל של מנעול ליד כתובת האתר אומר שהחיבור הוא HTTPS: המידע בין הדפדפן לשרת מוצפן.' },
  quiz: [
    { q: 'איזה שירות עובד בפורט 80?', a: ['HTTP', 'HTTPS', 'DNS', 'FTP'], c: 0 },
    { q: 'למה משתמשים ב-HTTPS באתר של בנק?', a: ['כדי שהמידע יעבור מוצפן', 'כי זה מהיר', 'כי אין DNS', 'כדי לחסוך חשמל'], c: 0 },
    { q: 'HTTP מצפין את המידע שעובר ברשת.', a: ['לא נכון', 'נכון'], c: 0 },
    { q: 'הדפדפן במחשב שלכם הוא:', a: ['לקוח (Client)', 'שרת', 'נתב', 'מתג'], c: 0 },
    { q: 'באיזה פורט עובד SSH?', a: ['22', '23', '21', '80'], c: 0 },
    { q: 'מה ההבדל בין Telnet ל-SSH?', a: ['SSH מוצפן, Telnet גלוי', 'Telnet מוצפן, SSH גלוי', 'אין הבדל', 'SSH רק לאלחוט'], c: 0 },
    { q: 'באיזה פורט עובד HTTPS?', a: ['443', '80', '25', '53'], c: 0 },
    { q: 'מה עושה שרת אינטרנט (Web Server)?', a: ['שולח דפים לדפדפנים שמבקשים', 'מתרגם שמות לכתובות', 'נותן כתובות IP', 'מחבר כבלים'], c: 0 },
    { q: 'מה משמעות ה-S ב-HTTPS?', a: ['Secure, מאובטח', 'Speed, מהיר', 'Server, שרת', 'Small, קטן'], c: 0 },
  ],
  make: (G, level) => new Avenue(G, level),
};
