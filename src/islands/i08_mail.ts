/**
 * Island 8: the floating mail centre (SMTP / POP3 / IMAP). Letters leave the outbox and must go into the SMTP pipe
 * of the right domain (the part after @). They arrive on that domain's mail server. POP3 readers: carry the letter
 * home (it leaves the server). Silver: IMAP readers: the letter STAYS on the server, sync it at the IMAP screen.
 * Gold: Ra'ashan pushes spam onto the servers: bin it before anyone reads it.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco } from '../core/art';
import { sfx } from '../core/audio';

const DOMAINS = [
  { d: 'gmail.com', c: '#ff6b5b', z: -3.4 },
  { d: 'walla.co.il', c: '#4c9be8', z: 3.4 },
];
const PEOPLE = [
  { n: 'dana', he: 'דנה', dom: 0 }, { n: 'yoni', he: 'יוני', dom: 0 },
  { n: 'noa', he: 'נועה', dom: 1 }, { n: 'eli', he: 'אלי', dom: 1 },
];
const SRV_CAP = 5;
type Mode = 'pop' | 'imap' | 'spam';
interface Letter { id: number; to: number; mode: Mode; state: 'out' | 'pipe' | 'srv'; t: number; max: number; it: Item }

class Mail implements IslandLogic {
  duration = 190;
  thresholds: [number, number, number] = [190, 355, 520];
  rulerAt: [number, number, number] = [-8.6, -3.6, 60];
  spawns: [number, number][] = [[-6, 1], [5, 0], [-6, -1.2], [5, 2]];
  outbox!: Station; screen: Station | null = null; bin: Station | null = null;
  pipes: Station[] = []; servers: Station[] = []; houses: Station[] = [];
  letters: Letter[] = [];
  nextId = 1; spawnT = 2; spamT = 12; syncT = 0;
  flying: { L: Letter; from: THREE.Vector3; to: Station; t: number }[] = [];
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [205, 370, 550];
    if (level === 2) this.thresholds = [220, 395, 575];
  }
  setup() {
    const G = this.G;
    G.addFloor({ x: -5.6, z: 0, w: 8, d: 9.6, color: '#ffe3d1' });
    G.addFloor({ x: 5.4, z: 0, w: 8.4, d: 9.6, color: '#e8f1ff' });
    G.addFloor({ x: -0.3, z: 0, w: 3.2, d: 1.7, color: '#c99a6b' });
    this.outbox = G.addStation(new Station('st_mailbox', -8.4, 0.6, 1.4, 1.4, '#ff8a5b', 1.0));
    this.outbox.setSign('📤 דואר יוצא', '#ff8a5b', '#fff', 2.0, 0.42); this.outbox.cap = 4; this.outbox.data.takeable = true;
    DOMAINS.forEach((D, i) => {
      const p = G.addStation(new Station('st_pipe', -2.8, D.z * 0.8, 1.2, 1.2, D.c, 1.0));
      p.setSign(`SMTP 25 → @${D.d}`, D.c, '#fff', 2.2, 0.38);
      p.accept = (it, pl) => this.toPipe(i, it, pl);
      this.pipes.push(p);
      const s = G.addStation(new Station('st_shelf', 4.4, D.z, 2.6, 0.9, D.c, 1.1));
      s.setSign(`🖥 שרת ${D.d}`, D.c, '#fff', 2.1, 0.38); s.data.takeable = true;
      s.accept = (it) => { const L = this.L(it); if (!L || L.state !== 'srv' || L.to === -1 || PEOPLE[L.to].dom !== i || s.hold.length >= SRV_CAP) return false; G.rest(it, s); return true; };
      this.servers.push(s);
    });
    PEOPLE.forEach((P, i) => {
      const h = G.addStation(new Station('st_house', 8.6, -3.9 + i * 2.6, 1.3, 1.6, DOMAINS[P.dom].c, 1.0));
      h.setSign(`🏠 ${P.he}`, '#fff', '#2a2036', 2.4, 0.42);
      h.accept = (it, pl) => this.toHouse(i, it, pl);
      this.houses.push(h);
    });
    if (this.level >= 1) {
      this.screen = G.addStation(new Station('st_screen', 2.0, 0, 1.2, 1.0, '#16b3a3', 1.0));
      this.screen.setSign('📱 IMAP 143 · סנכרון', '#16b3a3', '#fff', 2.3, 0.38);
      this.screen.canWork = () => this.syncable() !== null;
      this.screen.work = (p, dt) => this.sync(p, dt);
    }
    if (this.level === 2) {
      this.bin = G.addStation(new Station('st_bin', 6.0, 0, 1.0, 1.0, '#8d97a6', 0.8));
      this.bin.setSign('🗑 ספאם', '#8d97a6', '#fff', 1.8, 0.4);
      this.bin.accept = (it, pl) => this.toBin(it, pl);
    }
    G.addDeco(deco('env_balloon', '#ff8a5b'), -8.6, 4.2, 0, 0);
    G.addDeco(deco('env_lamp'), 1.4, 4.2, 0, 0.3);
  }
  L(it: Item) { return this.letters.find((l) => l.it === it); }
  addr(to: number) { const P = PEOPLE[to]; return `${P.n}@${DOMAINS[P.dom].d}`; }
  newLetter(force?: { to?: number; mode?: Mode }): Letter | null {
    const G = this.G;
    if (this.outbox.hold.length >= this.outbox.cap && !force) return null;
    const to = force?.to ?? Math.floor(Math.random() * PEOPLE.length);
    const mode: Mode = force?.mode ?? (this.level >= 1 && Math.random() < 0.4 ? 'imap' : 'pop');
    const it = new Item('it_letter', mode === 'imap' ? '#bff3ea' : '#fff4e0', '✉ ' + this.addr(to));
    it.data.letter = true;
    G.addItem(it, this.outbox.x, this.outbox.z, this.outbox.topY); G.rest(it, this.outbox);
    const max = 70 * G.timeMul;
    const L: Letter = { id: this.nextId++, to, mode, state: 'out', t: max, max, it };
    this.letters.push(L);
    sfx('pop');
    return L;
  }
  newSpam() {
    const G = this.G;
    const s = pick(this.servers);
    if (s.hold.length >= SRV_CAP) return;
    const it = new Item('it_letter', '#c9b8e8', '✉ prize@win-win.xx 🎁', '#e9dcff');
    it.data.letter = true;
    G.addItem(it, s.x, s.z, s.topY); G.rest(it, s);
    const max = 40 * G.timeMul;
    this.letters.push({ id: this.nextId++, to: -1, mode: 'spam', state: 'srv', t: max, max, it });
    G.popAt('רעשן שלח ספאם! 🌩', new THREE.Vector3(s.x, 2.2, s.z), '#8e6cff');
  }
  toPipe(i: number, it: Item, p: Player | null): boolean {
    const G = this.G, L = this.L(it);
    const at = new THREE.Vector3(this.pipes[i].x, 0, this.pipes[i].z);
    if (!L) return false;
    if (L.state !== 'out') { G.bad(at, -2, 'המכתב כבר נשלח'); return false; }
    if (PEOPLE[L.to].dom !== i) { G.bad(at, -5, `@${DOMAINS[PEOPLE[L.to].dom].d}: צינור אחר!`); return false; }
    L.state = 'pipe';
    G.rest(it, this.pipes[i]);
    this.flying.push({ L, from: new THREE.Vector3(this.pipes[i].x, 1, this.pipes[i].z), to: this.servers[i], t: 0 });
    G.addScore(6, at); sfx('whoosh');
    if (p) p.delivered++;
    G.emit('sent', L);
    return true;
  }
  toHouse(h: number, it: Item, p: Player | null): boolean {
    const G = this.G, L = this.L(it);
    const at = new THREE.Vector3(this.houses[h].x, 0, this.houses[h].z);
    if (!L) return false;
    if (L.mode === 'spam') { G.bad(at, -10, 'ספאם הגיע הביתה! 🌩'); this.drop(L); return true; }
    if (L.state !== 'srv') { G.bad(at, -3, 'קודם דרך SMTP לשרת'); return false; }
    if (L.to !== h) { G.bad(at, -4, `זה ל-${PEOPLE[L.to].he}`); return false; }
    if (L.mode === 'imap') { G.bad(at, -4, 'ב-IMAP המכתב נשאר בשרת: סנכרנו במסך'); return false; }
    this.drop(L);
    G.good(at, 22, 'POP3: הורד הביתה ✔');
    if (p) p.delivered++;
    G.emit('done', L);
    return true;
  }
  toBin(it: Item, p: Player | null): boolean {
    const G = this.G, L = this.L(it);
    const at = new THREE.Vector3(this.bin!.x, 0, this.bin!.z);
    if (!L) return false;
    if (L.mode !== 'spam') { G.bad(at, -8, 'זה מכתב אמיתי!'); return false; }
    this.drop(L);
    G.good(at, 12, 'ספאם סונן ✔');
    if (p) p.delivered++;
    return true;
  }
  drop(L: Letter) { this.letters = this.letters.filter((x) => x !== L); if (!L.it.dead) this.G.removeItem(L.it); }
  syncable(): Letter | null {
    return this.letters.find((l) => l.mode === 'imap' && l.state === 'srv' && l.it.on && this.servers.includes(l.it.on)) ?? null;
  }
  sync(p: Player, dt: number) {
    const L = this.syncable();
    if (!L || !this.screen) return;
    this.syncT += dt; this.screen.progress = this.syncT / 1.4;
    if (this.syncT < 1.4) return;
    this.syncT = 0; this.screen.progress = -1;
    const at = new THREE.Vector3(this.screen.x, 0, this.screen.z);
    this.G.good(at, 22, `IMAP: מסונכרן לטלפון ולמחשב של ${PEOPLE[L.to].he} ✔`);
    this.G.popAt('📱💻 המכתב נשאר בשרת', L.it.pos.clone().setY(1.8), '#16b3a3');
    this.drop(L);
    p.delivered++;
    this.G.emit('done', L);
  }
  update(dt: number) {
    const G = this.G;
    for (const f of this.flying) {
      f.t += dt / 1.6;
      const k = Math.min(1, f.t), to = new THREE.Vector3(f.to.x, f.to.topY, f.to.z);
      if (f.L.it.dead) { f.t = 9; continue; }
      f.L.it.pos.lerpVectors(f.from, to, k); f.L.it.pos.y += Math.sin(k * Math.PI) * 2.2;
      if (k >= 1) {
        const pipe = this.pipes.find((p) => p.hold.includes(f.L.it));
        if (pipe) pipe.hold = pipe.hold.filter((h) => h !== f.L.it);
        f.L.it.on = null; f.L.state = 'srv';
        if (f.to.hold.length < SRV_CAP) G.rest(f.L.it, f.to); else f.L.it.pos.set(f.to.x - 1.6, 0, f.to.z);
        sfx('land'); G.emit('arrived', f.L);
      }
    }
    this.flying = this.flying.filter((f) => f.t < 1);
    if (!G.tutorial) {
      this.spawnT -= dt;
      if (this.spawnT <= 0) { this.newLetter(); this.spawnT = 8 / G.scaleK() * (0.8 + Math.random() * 0.4); }
      if (this.level === 2) { this.spamT -= dt; if (this.spamT <= 0) { this.newSpam(); this.spamT = 14 * (0.7 + Math.random() * 0.6); } }
      for (const L of this.letters) {
        L.t -= dt;
        if (L.t <= 0) {
          if (L.mode === 'spam') { G.bad(L.it.pos.clone().setY(0), -6, 'מישהו פתח ספאם 🌩'); }
          else G.bad(L.it.pos.clone().setY(0), -8, `המכתב ל-${PEOPLE[L.to].he} איחר`);
          if (!L.it.dead) G.removeItem(L.it);
        }
      }
      this.letters = this.letters.filter((l) => l.t > 0);
    }
    if (this.screen && !G.players.some((p) => p.working === this.screen)) { this.syncT = 0; this.screen.progress = -1; }
  }
  lost(it: Item) {
    const L = this.L(it);
    if (!L) return;
    if (L.mode === 'spam') { this.G.addScore(4); this.G.popAt('הספאם נפל לעננים 👍', it.pos.clone().setY(1), '#16b3a3'); }
    else this.G.bad(it.pos.clone().setY(0), -6, 'מכתב נפל!');
    this.letters = this.letters.filter((x) => x !== L);
  }
  orders(): OrderView[] {
    return this.letters.slice().sort((a, b) => a.t - b.t).slice(0, 6).map((L) => ({
      id: L.id, icon: L.mode === 'spam' ? '🌩' : L.mode === 'imap' ? '📱' : '✉',
      text: L.mode === 'spam' ? 'ספאם בשרת!' : this.addr(L.to),
      sub: L.mode === 'spam' ? 'לפח לפני שנפתח' : L.state === 'out' ? 'לצינור SMTP הנכון' : L.state === 'pipe' ? 'בדרך...' : L.mode === 'imap' ? 'IMAP: סנכרון במסך' : 'POP3: הביתה',
      t: L.t, max: L.max, color: L.mode === 'spam' ? '#8e6cff' : L.mode === 'imap' ? '#16b3a3' : DOMAINS[PEOPLE[L.to].dom].c,
    }));
  }
  status() { return this.level === 0 ? 'שליחה = SMTP (25) לפי הדומיין שאחרי @ · קבלה = POP3 (110) מוריד הביתה' : this.level === 1 ? '📱 IMAP (143): המכתב נשאר בשרת, מסנכרנים במסך' : '🌩 רעשן שולח ספאם לשרתים: לפח!'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    const left = b.pos.x < 0;
    if (b.carry) {
      const L = this.L(b.carry);
      if (!L) return { k: 'floor', x: b.pos.x, z: b.pos.z };
      if (L.mode === 'spam') return this.bin ? { k: 'drop', st: this.bin } : { k: 'floor', x: b.pos.x, z: b.pos.z };
      if (L.state === 'out') return { k: 'drop', st: this.pipes[PEOPLE[L.to].dom] };
      if (L.mode === 'imap') return { k: 'drop', st: this.servers[PEOPLE[L.to].dom] };
      return { k: 'drop', st: this.houses[L.to] };
    }
    const free = (it: Item) => !it.dead && !it.holder && (!it.claim || it.claim === b) && !this.flying.some((f) => f.L.it === it);
    const busy = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    const fromOut = () => { const L = this.letters.find((l) => l.state === 'out' && free(l.it)); return L ? { k: 'pick', it: L.it } as Goal : null; };
    const fromSrv = () => {
      const spam = this.letters.find((l) => l.mode === 'spam' && free(l.it));
      if (spam && this.bin) return { k: 'pick', it: spam.it } as Goal;
      if (this.screen && this.syncable() && !busy(this.screen)) return { k: 'work', st: this.screen } as Goal;
      const L = this.letters.find((l) => l.state === 'srv' && l.mode === 'pop' && free(l.it));
      return L ? { k: 'pick', it: L.it } as Goal : null;
    };
    return (left ? fromOut() ?? fromSrv() : fromSrv() ?? fromOut()) ?? { k: 'goto', x: left ? -5 : 3.5, z: left ? 0 : -1 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let sent = 0, done = 0;
    G.on('sent', () => sent++); G.on('done', () => done++);
    await T.say('ברוכים הבאים למרכז הדואר! אני המלכה סמטפ. כתובת מייל בנויה כך: שם@דומיין. מה שאחרי ה-@ הוא הדומיין, והוא קובע לאיזה שרת דואר המכתב הולך.');
    await T.say('שליחת מייל עוברת בפרוטוקול SMTP, בפורט 25: מהמחשב שלכם לשרת הדואר, ומשרת לשרת. אצלנו: הצינורות. לכל דומיין צינור משלו.');
    const L1 = this.newLetter({ to: 0, mode: 'pop' })!;
    await T.task(`קחו את המכתב ל-${this.addr(0)} מהדואר היוצא והכניסו לצינור של gmail.com.`, () => sent >= 1, () => (L1.state === 'out' ? this.pipes[0] : this.servers[0]).obj.position.clone());
    await T.ask({ q: 'באיזה פרוטוקול שולחים מייל?', a: ['SMTP', 'POP3', 'IMAP', 'DHCP'], c: 0, e: 'SMTP: Simple Mail Transfer Protocol, פורט 25.' });
    await T.say('כדי לקרוא מייל, מושכים אותו מהשרת. ב-POP3 (פורט 110) המכתב יורד למחשב ונמחק מהשרת. כמו לקחת מכתב מתיבת הדואר הביתה.');
    await T.task('המכתב הגיע לשרת gmail.com. דנה משתמשת ב-POP3: הביאו לה את המכתב הביתה 🏠.', () => done >= 1, () => (L1.it.holder ? this.houses[0] : this.servers[0]).obj.position.clone());
    await T.say('ב-IMAP (פורט 143) המכתב נשאר בשרת, וכל המכשירים רואים אותו: גם הטלפון וגם המחשב. לכן היום רוב האנשים משתמשים ב-IMAP.');
    await T.ask({ q: 'קראתי מייל בטלפון וגם במחשב, והוא עדיין בשרת. איזה פרוטוקול?', a: ['IMAP', 'POP3', 'SMTP', 'FTP'], c: 0, e: 'IMAP משאיר את המכתבים בשרת ומסנכרן את כל המכשירים.' });
    await T.say('במשמרת: שימו לב לדומיין שאחרי ה-@, והביאו את המכתבים לפני שהזמן נגמר!');
  }
}

export const island8: IslandDef = {
  n: 8, name: 'מרכז הדואר המרחף', topic: 'SMTP, POP3, IMAP', punch: 'מיון לפי דומיין',
  ruler: { model: 'ru_smtp', name: 'המלכה סמטפ', title: 'מלכת מרכז הדואר', color: '#ff8a5b' },
  music: 'post', sky: ['#ffd6c2', '#fff2e0'], color: '#ff8a5b',
  levels: ['שליחה ב-SMTP, הורדה ב-POP3', 'קוראי IMAP: סנכרון בשרת', 'רעשן שולח ספאם'],
  perk: 'speed',
  card: { title: 'שם@דומיין', text: 'שרת הדואר של השולח מוצא את שרת היעד לפי הדומיין שאחרי ה-@ (בעזרת DNS), ומעביר אליו את המכתב ב-SMTP.' },
  quiz: [
    { q: 'באיזה פרוטוקול שולחים מייל?', a: ['SMTP', 'POP3', 'IMAP', 'HTTP'], c: 0 },
    { q: 'הפורט של SMTP הוא:', a: ['25', '110', '143', '53'], c: 0 },
    { q: 'הפורט של POP3 הוא:', a: ['110', '25', '143', '80'], c: 0 },
    { q: 'הפורט של IMAP הוא:', a: ['143', '110', '25', '21'], c: 0 },
    { q: 'ב-POP3, אחרי שהמכתב ירד למחשב:', a: ['הוא נמחק מהשרת', 'הוא נשאר בשרת', 'הוא נשלח שוב', 'הוא מוצפן'], c: 0 },
    { q: 'למה רוב האנשים היום משתמשים ב-IMAP?', a: ['המכתבים נשארים בשרת ורואים אותם בכל המכשירים', 'הוא שולח מהר יותר', 'הוא חוסם ספאם', 'הוא לא צריך אינטרנט'], c: 0 },
    { q: 'בכתובת dana@walla.co.il, מה הדומיין?', a: ['walla.co.il', 'dana', 'co.il', '@'], c: 0 },
    { q: 'SMTP, POP3 ו-IMAP עובדים מעל:', a: ['TCP', 'UDP', 'ARP', 'אף אחד'], c: 0 },
  ],
  make: (G, level) => new Mail(G, level),
};
