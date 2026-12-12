/**
 * Island 5: the hanging library (DNS). Three floating tiers: the local DNS desk below, the TLD towers in the middle,
 * the root at the top. A request scroll climbs the hierarchy (root -> TLD -> domain server), each tower stamps a
 * referral, and the answer card comes back down. Silver: a cache shelf answers repeats at once (until TTL ends).
 * Gold: a forger slips fake cards into the cache (cache poisoning): bin them before they are used.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, figure, type Figure } from '../core/art';
import { sfx } from '../core/audio';

interface NameDef { name: string; chain: string[]; ip: string }
const NAMES: NameDef[] = [
  { name: 'shop.co.il', chain: ['root', 'il', 'coil'], ip: '93.12.4.7' },
  { name: 'news.co.il', chain: ['root', 'il', 'coil'], ip: '93.12.9.30' },
  { name: 'school.org.il', chain: ['root', 'il', 'orgil'], ip: '81.20.5.11' },
  { name: 'park.org.il', chain: ['root', 'il', 'orgil'], ip: '81.20.7.2' },
  { name: 'game.com', chain: ['root', 'com', 'comdom'], ip: '52.8.14.3' },
  { name: 'video.com', chain: ['root', 'com', 'comdom'], ip: '52.8.40.9' },
];
const TOWERS: Record<string, { label: string; x: number; z: number; color: string }> = {
  root: { label: 'שורש  .', x: 0, z: -3.8, color: '#ffc94a' },
  il: { label: '.il', x: -5, z: -0.5, color: '#4c9be8' },
  com: { label: '.com', x: 5, z: -0.5, color: '#ff8a7a' },
  coil: { label: 'co.il', x: -7.6, z: 2.9, color: '#7fcf8a' },
  orgil: { label: 'org.il', x: -4.2, z: 2.9, color: '#b9a6ff' },
  comdom: { label: 'שרתי .com', x: 7.4, z: 2.9, color: '#ff9ad5' },
};

class Library implements IslandLogic {
  duration = 190;
  thresholds: [number, number, number] = [180, 340, 490];
  rulerAt: [number, number, number] = [2.3, -4.2, -60];
  spawns: [number, number][] = [[-0.6, 3.2], [1.6, 3.2], [-1.8, 2.4], [2.8, 2.4]];
  local!: Station; cache: Station | null = null; bin: Station | null = null;
  towers = new Map<string, Station>();
  reqT = 2;
  forgeT = 18;
  houses: { name: string; t: number; max: number; id: number }[] = [];
  nextId = 1;
  librarians: Figure[] = [];
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [205, 385, 550];
    if (level === 2) this.thresholds = [205, 385, 550];
  }
  setup() {
    const G = this.G, L = this.level;
    // three tiers with catwalks
    G.addFloor({ x: 0, z: -3.9, w: 7, d: 2.6, color: '#fff2c2' });
    G.addFloor({ x: 0, z: -0.4, w: 15, d: 2.6, color: '#e4ecff' });
    G.addFloor({ x: 0, z: 3.2, w: 19, d: 3.0, color: '#f3e3c2' });
    for (const x of [-2.4, 2.4]) G.addFloor({ x, z: -2.15, w: 1.1, d: 1.0, color: '#c99a6b' });
    for (const x of [-6, 0, 6]) G.addFloor({ x, z: 1.4, w: 1.1, d: 1.1, color: '#c99a6b' });
    for (const [id, t] of Object.entries(TOWERS)) {
      const st = G.addStation(new Station('st_tower', t.x, t.z, 1.3, 1.0, t.color, 0.95));
      st.setSign(t.label, t.color, '#2a2036', 3.0, 0.48);
      st.data.id = id; st.data.t = 0;
      st.accept = (it, p) => this.toTower(st, it, p);
      st.work = (p, dt) => this.stamp(st, p, dt);
      st.canWork = () => st.hold.some((h) => h.data.scroll && h.data.next === id);
      st.cap = 0;
      this.towers.set(id, st);
    }
    this.local = G.addStation(new Station('st_desk', 0, 3.6, 2.2, 1.0, '#16b3a3', 0.9));
    this.local.setSign('שרת DNS מקומי', '#16b3a3', '#fff', 2.1, 0.45);
    this.local.data.takeable = true;
    this.local.accept = (it, p) => this.toLocal(it, p);
    if (L >= 1) {
      this.cache = G.addStation(new Station('st_shelf', 4.0, 3.9, 2.4, 0.7, '#ffc94a', 1.4));
      this.cache.setSign('📦 מטמון (Cache)', '#ffc94a', '#2a2036', 2.1, 0.42);
      this.cache.cap = 4; this.cache.data.takeable = true;
    }
    if (L === 2) {
      this.bin = G.addStation(new Station('st_bin', 8.6, 3.9, 0.9, 0.9, '#8d97a6', 0.9));
      this.bin.setSign('🗑 מזויף', '#ffffff', '#2a2036', 1.7, 0.36);
      this.bin.accept = (it, p) => this.toBin(it, p);
    }
    G.addDeco(deco('st_shelf', '#b9a6ff'), -8.4, 3.9, 0, 0.8);
    G.addDeco(deco('env_lamp'), 3.2, -3.9, 0, 0.3);
    G.addDeco(deco('env_lamp'), -3.2, -3.9, 0, 0.3);
  }
  newRequest(nd?: NameDef) {
    const n = nd ?? pick(this.level === 0 ? NAMES.slice(0, 4).concat(NAMES.slice(4, 5)) : NAMES);
    const it = new Item('it_scroll', '#fff4e0', n.name + ' ?');
    it.data.scroll = true; it.data.nd = n; it.data.step = 0; it.data.next = n.chain[0];
    const id = this.nextId++;
    it.data.req = id;
    const max = 50 * this.G.timeMul;
    this.houses.push({ name: n.name, t: max, max, id });
    this.G.addItem(it, this.local.x, this.local.z, this.local.topY);
    this.G.rest(it, this.local);
    sfx('pop');
    return it;
  }
  toTower(st: Station, it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.scroll) { if (it.data.answer) { G.bad(new THREE.Vector3(st.x, 0, st.z), -2, 'התשובה חוזרת לדלפק המקומי'); } return false; }
    const id = st.data.id as string;
    if (it.data.next !== id) {
      G.bad(new THREE.Vector3(st.x, 0, st.z), -3, `לא כאן: חפשו את ${TOWERS[it.data.next as string].label}`);
      return false;
    }
    if (st.hold.length) { G.popAt('תפוס, רגע…', new THREE.Vector3(st.x, 2, st.z)); return false; }
    G.rest(it, st);
    it.pos.y = st.topY; sfx('drop');
    if (p) p.delivered++;
    return true;
  }
  stamp(st: Station, p: Player, dt: number) {
    const it = st.hold.find((h) => h.data.scroll && h.data.next === st.data.id);
    if (!it) return;
    st.data.t = (st.data.t as number) + dt;
    st.progress = (st.data.t as number) / 0.9;
    if ((st.data.t as number) < 0.9) return;
    st.data.t = 0; st.progress = -1;
    const nd = it.data.nd as NameDef;
    const step = (it.data.step as number) + 1;
    const G = this.G;
    sfx('stamp');
    if (step >= nd.chain.length) {
      // the domain server knows the answer
      G.removeItem(it);
      const ans = new Item('it_card', '#4cd964', `${nd.name} = ${nd.ip}`);
      ans.data.answer = true; ans.data.nd = nd; ans.data.req = it.data.req;
      G.addItem(ans, st.x, st.z, st.topY); G.rest(ans, st); st.data.takeable = true;
      G.addScore(8, new THREE.Vector3(st.x, 0, st.z));
      G.popAt('נמצא! ' + nd.ip, new THREE.Vector3(st.x, 2.2, st.z), '#16a34a');
      G.emit('answer');
    } else {
      it.data.step = step; it.data.next = nd.chain[step];
      it.setText(`${nd.name} → ${TOWERS[nd.chain[step]].label}`, '#fff4e0');
      st.data.takeable = true;
      G.addScore(5, new THREE.Vector3(st.x, 0, st.z));
      G.popAt('שאלו את ' + TOWERS[nd.chain[step]].label, new THREE.Vector3(st.x, 2.2, st.z), '#2a2036');
      G.emit('referral', step);
    }
    void p;
  }
  toLocal(it: Item, p: Player | null): boolean {
    const G = this.G;
    if (it.data.scroll) return false;
    if (!it.data.answer && !it.data.cached) return false;
    const nd = it.data.nd as NameDef;
    const at = new THREE.Vector3(this.local.x, 0, this.local.z);
    if (it.data.fake) { G.removeItem(it); G.bad(at, -20, '⚠ הרעלת מטמון! כתובת מזויפת'); return true; }
    // which request does it answer?
    const reqId = it.data.req as number | undefined;
    let h = this.houses.find((x) => x.id === reqId) ?? this.houses.find((x) => x.name === nd.name);
    if (!h) { G.bad(at, -2, 'אף אחד לא שאל על זה עכשיו'); return false; }
    this.houses = this.houses.filter((x) => x !== h);
    // drop the scroll still waiting for this request (answered from cache)
    const sc = G.items.find((x) => x.data.req === h!.id && x.data.scroll);
    if (sc) G.removeItem(sc);
    const fromCache = !!it.data.cached;
    G.removeItem(it);
    G.good(at, fromCache ? 22 : 30, fromCache ? '⚡ מהמטמון!' : `${nd.name} → ${nd.ip}`);
    if (p) p.delivered++;
    if (this.cache && !fromCache) {
      const c = new Item('it_card', '#ffe9a8', `${nd.name} = ${nd.ip}`);
      c.data.cached = true; c.data.nd = nd; c.data.ttl = 45 * G.timeMul; c.data.ttlMax = c.data.ttl;
      if (this.cache.hold.length >= this.cache.cap) { const old = this.cache.hold[0]; G.removeItem(old); }
      G.addItem(c, this.cache.x, this.cache.z, this.cache.topY); G.rest(c, this.cache);
    }
    G.emit('resolved', fromCache);
    return true;
  }
  toBin(it: Item, p: Player | null): boolean {
    const G = this.G;
    if (!it.data.cached && !it.data.answer) return false;
    G.removeItem(it);
    if (it.data.fake) { G.good(new THREE.Vector3(this.bin!.x, 0, this.bin!.z), 15, 'זיוף נתפס! 🕵'); if (p) p.delivered++; }
    else G.bad(new THREE.Vector3(this.bin!.x, 0, this.bin!.z), -6, 'זו הייתה תשובה אמיתית');
    return true;
  }
  update(dt: number) {
    const G = this.G;
    if (G.tutorial) return;
    this.reqT -= dt;
    if (this.reqT <= 0) {
      this.reqT = (this.level === 0 ? 7.5 : 6.5) / G.scaleK() * (0.8 + Math.random() * 0.4);
      // in silver/gold, ask again for names already in the cache sometimes
      const cached = this.cache?.hold.filter((c) => !c.data.fake) ?? [];
      if (cached.length && Math.random() < 0.45) this.newRequest(cached[Math.floor(Math.random() * cached.length)].data.nd as NameDef);
      else this.newRequest();
    }
    for (const h of this.houses) {
      h.t -= dt;
      if (h.t <= 0) {
        G.bad(new THREE.Vector3(this.local.x, 0, this.local.z), -8, `${h.name}: לא נמצא בזמן`);
        for (const it of G.items) if (it.data.req === h.id) G.removeItem(it);
      }
    }
    this.houses = this.houses.filter((h) => h.t > 0);
    if (this.cache) for (const c of [...this.cache.hold]) {
      c.data.ttl = (c.data.ttl as number) - dt;
      if ((c.data.ttl as number) <= 0) { G.removeItem(c); G.popAt('TTL נגמר', new THREE.Vector3(this.cache.x, 2, this.cache.z), '#8d97a6'); }
    }
    if (this.level === 2) {
      this.forgeT -= dt;
      if (this.forgeT <= 0 && this.cache) {
        this.forgeT = 16 + Math.random() * 8;
        const nd = pick(NAMES);
        const f = new Item('it_card', '#ffb3a8', `${nd.name} = 6.6.6.6`);
        f.data.cached = true; f.data.fake = true; f.data.nd = nd; f.data.ttl = 40; f.data.ttlMax = 40;
        if (this.cache.hold.length >= this.cache.cap) G.removeItem(this.cache.hold[0]);
        G.addItem(f, this.cache.x, this.cache.z, this.cache.topY); G.rest(f, this.cache);
        G.popAt('🦹 מישהו שתל פתק במטמון!', new THREE.Vector3(this.cache.x, 2.4, this.cache.z), '#e5484d');
        this.houses.push({ name: nd.name, t: 45, max: 45, id: this.nextId++ });
      }
    }
    for (const st of this.towers.values()) if (!G.players.some((p) => p.working === st)) { st.data.t = 0; st.progress = -1; }
  }
  lost(it: Item) {
    const G = this.G;
    if (it.data.scroll || it.data.answer) {
      G.bad(it.pos.clone().setY(0), -5, 'נפל! שולחים שאלה חדשה');
      const nd = it.data.nd as NameDef;
      const h = this.houses.find((x) => x.id === it.data.req);
      if (h) { const s = new Item('it_scroll', '#fff4e0', nd.name + ' ?'); s.data.scroll = true; s.data.nd = nd; s.data.step = 0; s.data.next = nd.chain[0]; s.data.req = h.id; G.addItem(s, this.local.x, this.local.z, this.local.topY); G.rest(s, this.local); }
    }
  }
  orders(): OrderView[] {
    return this.houses.slice().sort((a, b) => a.t - b.t).slice(0, 7).map((h) => {
      const cached = this.cache?.hold.some((c) => !c.data.fake && (c.data.nd as NameDef).name === h.name);
      return { id: h.id, icon: cached ? '⚡' : '❓', text: h.name, sub: cached ? 'יש במטמון' : undefined, t: h.t, max: h.max, color: cached ? '#ffc94a' : '#16b3a3' };
    });
  }
  status() { return this.level === 0 ? 'מגילה ← שורש ← .il/.com ← שרת הדומיין · "עבודה" במגדל · התשובה חוזרת לדלפק' : this.level === 1 ? 'שאלה שכבר נשאלה? קחו את הכרטיס מהמטמון ⚡ (עד שה-TTL נגמר)' : 'יש מזייף! כרטיס חשוד (6.6.6.6) במטמון → לפח'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    if (b.carry) {
      const it = b.carry;
      if (it.data.scroll) return { k: 'drop', st: this.towers.get(it.data.next as string)! };
      if (it.data.fake && this.bin) return { k: 'drop', st: this.bin };
      if (it.data.answer || it.data.cached) return { k: 'drop', st: this.local };
      return { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const busy = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    for (const st of this.towers.values()) if (st.canWork!(b) && !busy(st)) return { k: 'work', st };
    if (this.cache) {
      const fake = this.cache.hold.find((c) => c.data.fake && (!c.claim || c.claim === b));
      if (fake && this.bin) return { k: 'pick', it: fake };
      const useful = this.cache.hold.find((c) => !c.data.fake && (!c.claim || c.claim === b) && this.houses.some((h) => h.name === (c.data.nd as NameDef).name));
      if (useful) return { k: 'pick', it: useful };
    }
    const its = G.items.filter((i) => !i.dead && !i.holder && !i.flying && (!i.claim || i.claim === b) && ((i.data.scroll && !(i.on && i.on.data.id === i.data.next)) || i.data.answer));
    if (its.length) { its.sort((a, c) => a.pos.distanceTo(b.pos) - c.pos.distanceTo(b.pos)); return { k: 'pick', it: its[0] }; }
    return { k: 'goto', x: b.pos.x < 0 ? -2 : 2, z: 2.6 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let refs = 0, answers = 0, resolved = 0;
    G.on('referral', () => refs++); G.on('answer', () => answers++); G.on('resolved', () => resolved++);
    await T.say('ברוכים הבאים לספרייה התלויה! אני המלך דומיין. אנשים זוכרים שמות כמו shop.co.il, אבל מחשבים צריכים כתובת IP. DNS מתרגם שם לכתובת IP.');
    await T.say('השאלה מגיעה קודם לשרת ה-DNS המקומי (הדלפק למטה). אם הוא לא יודע, שואלים לפי העץ: קודם את השורש (Root) למעלה, הוא מפנה ל-.il, ומשם ל-co.il, עד השרת שמכיר את השם.');
    const s = this.newRequest(NAMES[0]);
    await T.task('קחו את המגילה מהדלפק המקומי והניחו אותה במגדל השורש, למעלה.', () => refs >= 1 || answers >= 1 || (!!s.on && s.on.data.id === 'root'), () => (s.holder ? this.towers.get('root')!.obj.position.clone() : s.pos.clone()));
    await T.task('החזיקו "עבודה" ליד המגדל כדי לחפש. השורש יפנה אתכם הלאה.', () => refs >= 1, () => this.towers.get('root')!.obj.position.clone());
    await T.task('עכשיו ל-.il (בקומה האמצעית): הניחו וחפשו.', () => refs >= 2, () => this.towers.get('il')!.obj.position.clone());
    await T.task('ועכשיו ל-co.il: שם יודעים את התשובה.', () => answers >= 1, () => this.towers.get('coil')!.obj.position.clone());
    await T.task('הכרטיס הירוק הוא התשובה. החזירו אותו לדלפק המקומי.', () => resolved >= 1, () => this.local.obj.position.clone());
    await T.ask({ q: 'שרת ה-DNS המקומי לא מכיר שם. את מי הוא שואל ראשון (בשיטה ההיררכית)?', a: ['את שרת השורש (Root)', 'את שרת co.il', 'את הנתב', 'את המחשב השכן'], c: 0, e: 'מתחילים מהשורש, ויורדים בעץ: TLD (.il) ואז הדומיין.' });
    await T.say('אחרי שמוצאים תשובה, שומרים אותה במטמון (Cache) לזמן מוגבל (TTL). שאלה חוזרת? התשובה כבר שם, בלי לטפס.');
    await T.ask({ q: 'למה אתר שכבר ביקרנו בו מתורגם ב-DNS מהר יותר?', a: ['התשובה שמורה במטמון', 'האתר זז קרוב יותר', 'הכבל התחמם', 'השרת זוכר את הסיסמה'], c: 0, e: 'מטמון DNS חוסך את כל הטיפוס בעץ.' });
    await T.say('DNS עובד בפורט 53, ובדרך כלל מעל UDP: שאלה קצרה ותשובה קצרה. ומטמון שאפשר לזייף זה מסוכן: מי שמכניס כתובת מזויפת שולח אנשים לאתר הלא נכון.');
    await T.ask({ q: 'מה עושה שרת DNS?', a: ['מתרגם שם אתר לכתובת IP', 'נותן כתובות IP למחשבים חדשים', 'שולח מיילים', 'מצפין אתרים'], c: 0, e: 'DNS: שם ← כתובת IP. (מי נותן כתובות למחשבים? DHCP, באי 9.)' });
    await T.say('במשמרת: שאלות מגיעות לדלפק. טפסו, זרקו מגילות לחברים למעלה, וחפשו מהר. קדימה, לספרייה!');
  }
}

export const island5: IslandDef = {
  n: 5, name: 'הספרייה התלויה', topic: 'DNS: משם לכתובת', punch: 'מירוץ שליחים בגובה',
  ruler: { model: 'ru_domain', name: 'המלך דומיין', title: 'שומר השמות', color: '#7b3fb5' },
  music: 'library', sky: ['#b5c8f5', '#f3e6ff'], color: '#9b7cf0',
  levels: ['שורש ← TLD ← דומיין ← תשובה', 'מטמון: שאלה חוזרת עונה מיד', 'מזייף שותל פתקים במטמון'],
  perk: 'speed',
  card: { title: '13 שמות לשורש', text: 'שרתי השורש של DNS מסומנים באותיות a עד m, והם מפוזרים בעולם בעותקים רבים. הם לא יודעים כל שם, רק לאן להפנות הלאה.' },
  quiz: [
    { q: 'מה עושה שרת DNS?', a: ['מתרגם שם אתר לכתובת IP', 'מחלק כתובות IP', 'שולח מייל', 'מצפין מידע'], c: 0 },
    { q: 'שרת ה-DNS המקומי לא מכיר שם. את מי הוא שואל ראשון?', a: ['שרת השורש (Root)', 'שרת co.il', 'את הנתב', 'את ה-DHCP'], c: 0 },
    { q: 'סדרו את מסע השאלה של DNS:', a: ['מקומי ← שורש ← .il ← co.il', 'שורש ← מקומי ← co.il ← .il', 'co.il ← .il ← שורש ← מקומי', '.il ← שורש ← מקומי ← co.il'], c: 0 },
    { q: 'למה אתר שכבר ביקרנו בו מתורגם מהר יותר?', a: ['התשובה שמורה במטמון', 'השרת קרוב', 'יש פחות אנשים ברשת', 'הדפדפן מנחש'], c: 0 },
    { q: 'באיזה פורט עובד DNS?', a: ['53', '80', '25', '67'], c: 0 },
    { q: 'DNS עובד בדרך כלל מעל:', a: ['UDP', 'TCP בלבד', 'ARP', 'ICMP'], c: 0 },
    { q: 'בכתובת avi@gmail.com, מה זה gmail.com?', a: ['שם הדומיין של שרת הדואר', 'שם המשתמש', 'הסיסמה', 'מספר הפורט'], c: 0 },
    { q: 'מה זה TTL של תשובה במטמון DNS?', a: ['כמה זמן מותר לשמור אותה', 'מהירות הקו', 'שם השרת', 'מספר הפורט'], c: 0 },
    { q: 'מה מסוכן ב"הרעלת מטמון" DNS?', a: ['אנשים נשלחים לכתובת מזויפת', 'המחשב מתחמם', 'הכבל נקרע', 'הדפדפן נסגר'], c: 0 },
    { q: '.il ו-.com הם דוגמאות ל:', a: ['דומיינים עליונים (TLD)', 'כתובות IP', 'פורטים', 'פרוטוקולים'], c: 0 },
  ],
  make: (G, level) => new Library(G, level),
};
void figure;
