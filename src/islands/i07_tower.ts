/**
 * Island 7: the freight tower (FTP). Two decks: the client deck below, the server's storage deck above, joined by a
 * freight elevator (data channel, port 20) and a long footbridge. Nothing moves on the data channel until somebody
 * opens the transfer at the control panel (control channel, port 21). Asymmetric roles: controller, client runner,
 * storage runner. Silver: big heavy files. Gold: TFTP jobs (UDP 69) skip the panel and use the fast chute, which
 * sometimes drops a file.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, mesh, geo } from '../core/art';
import { sfx } from '../core/audio';

const FILES = [
  { n: 'photo.jpg', i: '🖼', c: '#ff8a7a' }, { n: 'game.zip', i: '📦', c: '#ffc94a' }, { n: 'song.mp3', i: '🎵', c: '#b9a6ff' },
  { n: 'notes.txt', i: '📝', c: '#fff4e0' }, { n: 'movie.mp4', i: '🎬', c: '#4c9be8' }, { n: 'map.png', i: '🗺', c: '#7fcf8a' },
];
interface Job { id: number; dir: 'up' | 'down'; file: typeof FILES[number]; state: 'cmd' | 'data'; tftp: boolean; big: boolean; t: number; max: number }

class Tower implements IslandLogic {
  duration = 190;
  thresholds: [number, number, number] = [210, 385, 560];
  rulerAt: [number, number, number] = [-9.0, 4.3, 60];
  spawns: [number, number][] = [[-5, 2.6], [3, -3], [-2, 3.2], [5, -2.4]];
  panel!: Station; pc!: Station; upShelf!: Station; doorTop!: Station; doorBot!: Station; chute: Station | null = null; chuteBot: Station | null = null;
  shelves: Station[] = [];
  jobs: Job[] = [];
  nextId = 1; jobT = 2; panelT = 0;
  cab!: THREE.Object3D; cabT = 0; cabItems: { it: Item; dir: 'up' | 'down'; t: number; chute?: boolean }[] = [];
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [225, 400, 575];
    if (level === 2) this.thresholds = [240, 430, 625];
  }
  setup() {
    const G = this.G;
    G.addFloor({ x: 0, z: 2.9, w: 19, d: 3.8, color: '#f6e7c8' });
    G.addFloor({ x: 0, z: -3.1, w: 19, d: 3.4, color: '#dfe6f5' });
    G.addFloor({ x: 8.8, z: -0.2, w: 1.2, d: 2.4, color: '#c99a6b' }); // footbridge
    G.addFloor({ x: -8.8, z: -0.2, w: 1.2, d: 2.4, color: '#c99a6b' });
    // control panel (port 21)
    this.panel = G.addStation(new Station('st_lever', -4.2, 2.3, 1.2, 1.0, '#e0a321', 1.0));
    this.panel.setSign('🎛 בקרה · 21', '#e0a321', '#fff', 1.9, 0.42);
    this.panel.work = (p, dt) => this.control(p, dt);
    this.panel.canWork = () => this.jobs.some((j) => j.state === 'cmd' && !j.tftp);
    // client PC
    this.pc = G.addStation(new Station('st_counter', -7.8, 3.6, 1.6, 1.1, '#4c9be8', 0.9));
    this.pc.setSign('💻 המחשב שלך', '#4c9be8', '#fff', 2.0, 0.42);
    this.pc.take = () => this.takeUpload();
    this.pc.accept = (it, p) => this.toPC(it, p);
    // elevator doors (port 20)
    this.doorBot = G.addStation(new Station('st_elevator', 0, 1.5, 1.9, 1.1, '#e0a321', 0.4));
    this.doorTop = G.addStation(new Station('st_elevator', 0, -1.9, 1.9, 1.1, '#e0a321', 0.4));
    this.doorBot.setSign('⬍ נתונים · 20', '#e0a321', '#fff', 1.7, 0.4);
    this.doorTop.setSign('⬍ נתונים · 20', '#e0a321', '#fff', 1.7, 0.4);
    for (const d of [this.doorBot, this.doorTop]) { d.accept = (it, p) => this.toDoor(d, it, p); d.data.takeable = true; }
    this.cab = mesh(geo.box(1.4, 0.18, 1.0, 0.05), '#c99a6b');
    this.cab.position.set(0, 0.2, 1.5); G.scene.add(this.cab);
    for (const s of [-1, 1]) { const pole = mesh(geo.cyl(0.07, 0.07, 3.2), '#8d97a6'); pole.position.set(s * 1.0, 1.6, -0.2); G.scene.add(pole); }
    // storage shelves on the upper deck
    [-6, -2.6].forEach((x, i) => {
      const sh = G.addStation(new Station('st_shelf', x, -4.1, 2.4, 0.7, '#b9a6ff', 1.2));
      sh.setSign('🗄 שרת · קבצים', '#b9a6ff', '#2a2036', 2.1, 0.38); sh.cap = 3;
      this.shelves.push(sh);
      for (let k = 0; k < 3; k++) this.stock(sh, FILES[i * 3 + k]);
    });
    this.upShelf = G.addStation(new Station('st_shelf', 5.0, -4.1, 2.6, 0.7, '#7fcf8a', 1.2));
    this.upShelf.setSign('⬆ העלאות', '#7fcf8a', '#2a2036', 2.1, 0.4);
    this.upShelf.accept = (it, p) => this.toUpShelf(it, p);
    if (this.level === 2) {
      this.chute = G.addStation(new Station('st_pipe', 3.0, -1.9, 1.0, 1.0, '#ff6b9a', 0.9));
      this.chute.setSign('⚡ TFTP · 69', '#ff6b9a', '#fff', 2.3, 0.4);
      this.chuteBot = G.addStation(new Station('st_pipe', 3.0, 1.5, 1.0, 1.0, '#ff6b9a', 0.9));
      this.chuteBot.setSign('⚡ TFTP', '#ff6b9a', '#fff', 2.3, 0.4);
      for (const c of [this.chute, this.chuteBot]) { c.accept = (it, p) => this.toChute(c, it, p); c.data.takeable = true; }
    }
    G.addDeco(deco('env_crane', '#e0a321'), 8.6, -4.2, 0, 0.8);
    G.addDeco(deco('env_lamp'), 4.5, 4.4, 0, 0.3);
  }
  stock(sh: Station, f: typeof FILES[number]) {
    const it = new Item('it_file', f.c, f.i + ' ' + f.n);
    it.data.file = f.n; it.data.server = true;
    this.G.addItem(it, sh.x, sh.z, sh.topY); this.G.rest(it, sh);
  }
  newJob(force?: Partial<Job>) {
    if (this.jobs.length >= 4 && !force) return null;
    const dir = force?.dir ?? (Math.random() < 0.55 ? 'down' : 'up');
    const tftp = force?.tftp ?? (this.level === 2 && Math.random() < 0.35);
    const big = this.level >= 1 && !tftp && Math.random() < 0.35;
    const file = force?.file ?? (dir === 'down' ? pick(this.G.items.filter((i) => i.data.server && !i.dead).map((i) => FILES.find((f) => f.n === i.data.file)!).filter(Boolean)) ?? FILES[0] : pick(FILES));
    const max = (big ? 70 : 55) * this.G.timeMul;
    const j: Job = { id: this.nextId++, dir, file, state: tftp ? 'data' : 'cmd', tftp, big, t: max, max };
    this.jobs.push(j);
    sfx('pop');
    return j;
  }
  control(p: Player, dt: number) {
    this.panelT += dt; this.panel.progress = this.panelT / 1.0;
    if (this.panelT < 1.0) return;
    this.panelT = 0; this.panel.progress = -1;
    const j = this.jobs.find((x) => x.state === 'cmd' && !x.tftp);
    if (!j) return;
    j.state = 'data';
    sfx('stamp');
    this.G.addScore(4, new THREE.Vector3(this.panel.x, 0, this.panel.z));
    this.G.popAt(j.dir === 'down' ? `RETR ${j.file.n}` : `STOR ${j.file.n}`, new THREE.Vector3(this.panel.x, 2.3, this.panel.z), '#e0a321');
    this.G.emit('cmd', j);
    void p;
  }
  takeUpload(): Item | null {
    const j = this.jobs.find((x) => x.dir === 'up' && !this.G.items.some((i) => i.data.job === x.id));
    if (!j) { this.G.popAt('אין מה להעלות', new THREE.Vector3(this.pc.x, 2, this.pc.z)); return null; }
    const it = new Item('it_file', j.file.c, '⬆ ' + j.file.i + ' ' + j.file.n);
    it.data.file = j.file.n; it.data.job = j.id; it.data.up = true; it.heavy = j.big;
    if (j.big) it.obj.scale.setScalar(1.4);
    return it;
  }
  jobFor(it: Item) {
    if (it.data.job) return this.jobs.find((j) => j.id === it.data.job);
    return this.jobs.find((j) => j.dir === 'down' && j.file.n === it.data.file && !this.G.items.some((x) => x !== it && x.data.job === j.id));
  }
  toDoor(d: Station, it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.file) return false;
    const j = this.jobFor(it);
    const at = new THREE.Vector3(d.x, 0, d.z);
    const top = d === this.doorTop;
    if (!j) { G.bad(at, -3, 'אף אחד לא ביקש את הקובץ הזה'); return false; }
    if (j.tftp) { G.bad(at, -2, 'זו עבודת TFTP: למגלשה ⚡'); return false; }
    if (j.state !== 'data') { G.bad(at, -4, 'קודם פקודה בבקרה (21)!'); return false; }
    if ((j.dir === 'down') !== top) { G.bad(at, -3, j.dir === 'down' ? 'הורדה יוצאת מלמעלה' : 'העלאה נכנסת מלמטה'); return false; }
    it.data.job = j.id; it.data.server = false;
    G.rest(it, d);
    this.cabItems.push({ it, dir: j.dir, t: 0 });
    sfx('whoosh');
    if (p) p.delivered++;
    if (j.dir === 'down') { const f = j.file; setTimeout(() => { if (!G.ended) { const sh = this.shelves.find((s) => s.hold.length < s.cap); if (sh) this.stock(sh, f); } }, 4000); }
    return true;
  }
  toChute(c: Station, it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.file) return false;
    const j = this.jobFor(it);
    const at = new THREE.Vector3(c.x, 0, c.z);
    if (!j || !j.tftp) { G.bad(at, -3, 'המגלשה רק ל-TFTP'); return false; }
    if ((j.dir === 'down') !== (c === this.chute)) { G.bad(at, -3, 'הכיוון הפוך'); return false; }
    it.data.job = j.id; it.data.server = false;
    G.rest(it, c);
    this.cabItems.push({ it, dir: j.dir, t: 0, chute: true });
    sfx('whoosh');
    if (p) p.delivered++;
    if (j.dir === 'down') { const f = j.file; setTimeout(() => { if (!G.ended) { const sh = this.shelves.find((s) => s.hold.length < s.cap); if (sh) this.stock(sh, f); } }, 4000); }
    return true;
  }
  finish(j: Job, at: THREE.Vector3, p: Player | null) {
    this.jobs = this.jobs.filter((x) => x !== j);
    this.G.good(at, j.big ? 35 : j.tftp ? 20 : 25, j.dir === 'down' ? '⬇ ההורדה הושלמה' : '⬆ ההעלאה הושלמה');
    if (p) p.delivered++;
    this.G.emit('done', j);
  }
  toPC(it: Item, p: Player | null): boolean {
    const j = it.data.job ? this.jobs.find((x) => x.id === it.data.job) : null;
    if (!j || j.dir !== 'down' || it.data.server) { if (it.data.up) { this.G.bad(it.pos.clone(), -2, 'זה להעלאה: למעלית'); } return false; }
    this.G.removeItem(it);
    this.finish(j, new THREE.Vector3(this.pc.x, 0, this.pc.z), p);
    return true;
  }
  toUpShelf(it: Item, p: Player | null): boolean {
    const j = it.data.job ? this.jobs.find((x) => x.id === it.data.job) : null;
    if (!j || j.dir !== 'up' || it.on) return false;
    this.G.removeItem(it);
    this.finish(j, new THREE.Vector3(this.upShelf.x, 0, this.upShelf.z), p);
    return true;
  }
  update(dt: number) {
    const G = this.G;
    // elevator / chute transport
    for (const c of this.cabItems) {
      c.t += dt * (c.chute ? 1.6 : 0.8);
      const from = c.chute ? (c.dir === 'down' ? this.chute! : this.chuteBot!) : (c.dir === 'down' ? this.doorTop : this.doorBot);
      const to = c.chute ? (c.dir === 'down' ? this.chuteBot! : this.chute!) : (c.dir === 'down' ? this.doorBot : this.doorTop);
      if (c.it.dead || c.it.holder) { c.t = 99; continue; }
      const k = Math.min(1, c.t);
      c.it.pos.set(from.x + (to.x - from.x) * k, 0.4 + Math.sin(k * Math.PI) * 1.2, from.z + (to.z - from.z) * k);
      if (!c.chute) this.cab.position.set(0, 0.2 + Math.sin(k * Math.PI) * 1.2, from.z + (to.z - from.z) * k);
      if (c.t >= 1) {
        from.hold = from.hold.filter((h) => h !== c.it);
        if (c.chute && Math.random() < 0.25 && !G.tutorial) {
          c.it.on = null; c.it.flying = true; c.it.vel.set(0, 2, 0); c.it.pos.set(to.x + 1.2, 0.6, (from.z + to.z) / 2);
          c.it.data.tftpDrop = true;
          G.popAt('⚡ נפל בדרך (UDP)', new THREE.Vector3(to.x, 2, (from.z + to.z) / 2), '#e5484d');
        } else { c.it.on = null; G.rest(c.it, to); sfx('land'); G.emit('arrived', c.it); }
      }
    }
    this.cabItems = this.cabItems.filter((c) => c.t < 1);
    if (!G.tutorial) {
      this.jobT -= dt;
      if (this.jobT <= 0) { this.newJob(); this.jobT = 9 / G.scaleK() * (0.8 + Math.random() * 0.4); }
      for (const j of this.jobs) { j.t -= dt; if (j.t <= 0) { G.bad(new THREE.Vector3(this.panel.x, 0, this.panel.z), -8, `${j.file.n}: נגמר הזמן`); for (const it of G.items) if (it.data.job === j.id) G.removeItem(it); } }
      this.jobs = this.jobs.filter((j) => j.t > 0);
    }
    if (!G.players.some((p) => p.working === this.panel)) { this.panelT = 0; this.panel.progress = -1; }
  }
  lost(it: Item) {
    const G = this.G;
    if (!it.data.file) return;
    if (it.data.tftpDrop) { G.addScore(-3); G.popAt('TFTP לא שולח שוב: נסו שוב', it.pos.clone().setY(1), '#e5484d'); }
    else G.bad(it.pos.clone().setY(0), -5, 'קובץ נפל!');
    if (it.data.server || (it.data.job && this.jobs.find((j) => j.id === it.data.job)?.dir === 'down')) { const f = FILES.find((x) => x.n === it.data.file); const sh = this.shelves.find((s) => s.hold.length < s.cap); if (f && sh) this.stock(sh, f); }
  }
  orders(): OrderView[] {
    return this.jobs.slice().sort((a, b) => a.t - b.t).slice(0, 6).map((j) => ({
      id: j.id, icon: j.dir === 'down' ? '⬇' : '⬆', text: `${j.file.i} ${j.file.n}`, sub: j.tftp ? 'TFTP ⚡ מגלשה' : j.state === 'cmd' ? 'מחכה לפקודה (21)' : `ערוץ נתונים פתוח (20)${j.big ? ' · כבד' : ''}`,
      t: j.t, max: j.max, color: j.tftp ? '#ff6b9a' : j.state === 'cmd' ? '#e0a321' : '#7fcf8a',
    }));
  }
  status() { return this.level === 0 ? '🎛 פקודה (21) ← קובץ למעלית (20) ← ⬇ למחשב / ⬆ למדף ההעלאות' : this.level === 1 ? 'קבצים גדולים כבדים ואיטיים: תכננו מי סוחב' : '⚡ עבודות TFTP: בלי בקרה, דרך המגלשה, אבל לפעמים נופל'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    const top = b.pos.z < 0;
    if (b.carry) {
      const it = b.carry;
      const j = this.jobFor(it);
      if (!j) { const sh = it.data.server && top ? this.shelves.find((x) => x.hold.length < x.cap) : null; return sh ? { k: 'drop', st: sh } : { k: 'floor', x: b.pos.x, z: b.pos.z }; }
      if (j.dir === 'down') {
        if (it.data.server) return j.tftp ? { k: 'drop', st: this.chute! } : j.state === 'data' ? { k: 'drop', st: this.doorTop } : { k: 'goto', x: this.doorTop.x - 1.4, z: this.doorTop.z - 0.8 };
        return { k: 'drop', st: this.pc };
      }
      if (it.on === null && it.data.up && !it.data.arrived) {
        if (top) return { k: 'drop', st: this.upShelf };
        return j.tftp ? { k: 'drop', st: this.chuteBot! } : j.state === 'data' ? { k: 'drop', st: this.doorBot } : G.players.some((p) => p !== b && p.working === this.panel) ? { k: 'goto', x: this.doorBot.x - 1.4, z: this.doorBot.z + 0.8 } : { k: 'floor', x: this.doorBot.x - 1.6, z: this.doorBot.z + 1.0 };
      }
      return { k: 'drop', st: this.upShelf };
    }
    const busy = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    // arrived items at doors / chutes on my deck
    const arrived = G.items.find((i) => !i.dead && !i.holder && i.on && (top ? [this.doorTop, this.chute] : [this.doorBot, this.chuteBot]).includes(i.on) && !this.cabItems.some((c) => c.it === i) && (!i.claim || i.claim === b));
    if (arrived) return { k: 'pick', it: arrived };
    if (!top) {
      if (this.panel.canWork!(b) && !busy(this.panel)) return { k: 'work', st: this.panel };
      const up = this.jobs.find((j) => j.dir === 'up' && (j.state === 'data' || j.tftp) && !G.items.some((i) => i.data.job === j.id));
      if (up) return { k: 'take', st: this.pc };
      const loose = G.items.find((i) => !i.dead && !i.holder && !i.on && i.pos.z > 0 && i.data.file && (!i.claim || i.claim === b));
      if (loose) return { k: 'pick', it: loose };
      return { k: 'goto', x: -3, z: 3.4 };
    }
    const down = this.jobs.find((j) => j.dir === 'down' && (j.state === 'data' || j.tftp) && !G.items.some((i) => i.data.job === j.id));
    if (down) { const f = G.items.find((i) => i.data.server && i.data.file === down.file.n && !i.holder && (!i.claim || i.claim === b)); if (f) return { k: 'pick', it: f }; }
    const looseTop = G.items.find((i) => !i.dead && !i.holder && !i.on && i.pos.z < 0 && i.data.file && (!i.claim || i.claim === b));
    if (looseTop && this.shelves.some((x) => x.hold.length < x.cap)) return { k: 'pick', it: looseTop };
    return { k: 'goto', x: 2, z: -3 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let cmds = 0, done = 0;
    G.on('cmd', () => cmds++); G.on('done', () => done++);
    await T.say('אני המלך פי-טי-פי, מנהל מגדל ההובלה. FTP הוא פרוטוקול להעברת קבצים: הורדה (Download) מהשרת למחשב, והעלאה (Upload) מהמחשב לשרת.');
    await T.say('ל-FTP יש שני ערוצים: ערוץ הבקרה בפורט 21, שבו שולחים פקודות ("תביא את game.zip"), וערוץ הנתונים בפורט 20, שבו הקובץ עצמו עובר. אצלנו: לוח הבקרה והמעלית.');
    this.newJob({ dir: 'down', file: FILES[1], tftp: false });
    await T.task('יש בקשת הורדה. החזיקו "עבודה" ליד לוח הבקרה 🎛 (פורט 21) כדי לשלוח את הפקודה.', () => cmds >= 1, () => this.panel.obj.position.clone());
    await T.task('עכשיו עלו לקומת השרת (בגשר שבצד), קחו את game.zip מהמדף והניחו במעלית (פורט 20).', () => G.items.some((i) => i.data.file === 'game.zip' && i.on === this.doorTop) || this.cabItems.length > 0 || done > 0, () => this.shelves[0].obj.position.clone());
    await T.task('הקובץ ירד! קחו אותו מהמעלית למטה והביאו למחשב 💻.', () => done >= 1, () => this.doorBot.obj.position.clone());
    await T.ask({ q: 'באיזה פורט מתחיל חיבור FTP (בקשה להתחלת שירות)?', a: ['21', '20', '22', '69'], c: 0, e: '21: ערוץ הבקרה (פקודות). 20: ערוץ הנתונים (הקבצים).' });
    await T.say('יש גם TFTP: גרסה פשוטה של FTP בלי שמות משתמש, שעובדת מעל UDP בפורט 69. מהירה, אבל אם משהו נופל אין מי שישלח שוב. ולהעברה מאובטחת יש SFTP ו-FTPS.');
    await T.ask({ q: 'TFTP עובד מעל:', a: ['UDP, פורט 69', 'TCP, פורט 21', 'TCP, פורט 20', 'UDP, פורט 53'], c: 0, e: 'TFTP: פשוט ומהיר, UDP 69.' });
    await T.say('במשמרת: אחד בבקרה, אחד למטה, אחד למעלה. בלי פקודה בפורט 21 המעלית לא זזה! קדימה, להעביר קבצים!');
  }
}

export const island7: IslandDef = {
  n: 7, name: 'מגדל ההובלה', topic: 'FTP: בקרה 21, נתונים 20', punch: 'תפקידים א-סימטריים',
  ruler: { model: 'ru_ftp', name: 'המלך פי-טי-פי', title: 'מנהל ההובלה', color: '#c77d00' },
  music: 'tower', sky: ['#a9d3f0', '#ffe9c2'], color: '#e0a321',
  levels: ['פקודה בבקרה, קובץ במעלית', 'קבצים גדולים וכבדים', 'עבודות TFTP במגלשה המהירה'],
  perk: 'work',
  card: { title: 'שני ערוצים', text: 'ב-FTP הפקודות והקבצים עוברים בשני חיבורים נפרדים: בקרה בפורט 21 ונתונים בפורט 20. כך אפשר לשלוח פקודה גם באמצע העברה.' },
  quiz: [
    { q: 'באיזה פורט מתחיל חיבור FTP (בקשה להתחלת שירות)?', a: ['21', '20', '22', '25'], c: 0 },
    { q: 'בפורט 20 ב-FTP עוברים:', a: ['הקבצים עצמם (נתונים)', 'הפקודות', 'שמות האתרים', 'המיילים'], c: 0 },
    { q: 'העלאה (Upload) פירושה:', a: ['מהמחשב שלי לשרת', 'מהשרת למחשב שלי', 'בין שני נתבים', 'ממתג למתג'], c: 0 },
    { q: 'TFTP עובד מעל:', a: ['UDP פורט 69', 'TCP פורט 21', 'TCP פורט 80', 'UDP פורט 53'], c: 0 },
    { q: 'מה ההבדל העיקרי בין TFTP ל-FTP?', a: ['TFTP פשוט, בלי התחברות, ומעל UDP', 'TFTP מוצפן', 'TFTP רק לתמונות', 'אין הבדל'], c: 0 },
    { q: 'איזו גרסה של FTP מאובטחת?', a: ['SFTP', 'TFTP', 'HTTP', 'Telnet'], c: 0 },
    { q: 'FTP עובד מעל:', a: ['TCP', 'UDP', 'ARP', 'ICMP'], c: 0 },
    { q: 'כמה ערוצים (חיבורים) יש ל-FTP?', a: ['שניים: בקרה ונתונים', 'אחד', 'ארבעה', 'אין חיבור בכלל'], c: 0 },
  ],
  make: (G, level) => new Tower(G, level),
};
