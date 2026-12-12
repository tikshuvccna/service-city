/**
 * Island 11: the exchange ("המרכזייה"), the finale with Noga. Everything together: a new device wants to reach a service.
 * Its request card must visit the stations in the right order and get a stamp at each one:
 *   web page: DHCP (address) -> DNS (name to IP) -> TCP (handshake) -> TLS lock (HTTPS) -> server 443
 * Silver adds mail (DHCP -> DNS -> TCP -> server 25, SMTP) and live calls (DHCP -> DNS -> UDP stage, no handshake).
 * Gold: Ra'ashan wanders and scrambles cards left on stations. Dash into him to chase him off.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, figure, type Figure } from '../core/art';
import { sfx } from '../core/audio';

type Step = 'dhcp' | 'dns' | 'tcp' | 'tls';
type Kind = 'web' | 'mail' | 'call';
const STEP: Record<Step, { he: string; icon: string; c: string; model: string }> = {
  dhcp: { he: 'DHCP · כתובת', icon: '🚡', c: '#4cc3b5', model: 'st_cablecar' },
  dns: { he: 'DNS · שם ← IP', icon: '📚', c: '#9b7cf0', model: 'st_desk' },
  tcp: { he: 'TCP · לחיצת יד', icon: '🤝', c: '#ff8a7a', model: 'st_pad' },
  tls: { he: 'HTTPS · מנעול', icon: '🔒', c: '#16b3a3', model: 'st_lock' },
};
const KIND: Record<Kind, { chain: Step[]; he: string; icon: string; dest: string; c: string }> = {
  web: { chain: ['dhcp', 'dns', 'tcp', 'tls'], he: 'דף אינטרנט', icon: '🌐', dest: 'שרת 443', c: '#16b3a3' },
  mail: { chain: ['dhcp', 'dns', 'tcp'], he: 'מייל', icon: '✉', dest: 'שרת 25', c: '#ff8a5b' },
  call: { chain: ['dhcp', 'dns'], he: 'שיחת וידאו', icon: '🎥', dest: 'במת UDP', c: '#b9a6ff' },
};
const SITES = ['anana.co.il', 'school.org.il', 'games.com', 'music.com'];
interface Req { id: number; kind: Kind; site: string; done: Step[]; t: number; max: number; it: Item }

class Hub implements IslandLogic {
  duration = 210;
  thresholds: [number, number, number] = [345, 620, 895];
  rulerAt: [number, number, number] = [-9.2, -3.6, 50];
  spawns: [number, number][] = [[-5, 0.5], [0, 0.5], [-5, 2], [3, 0.5]];
  counter!: Station; st = new Map<Step, Station>(); dests = new Map<Kind, Station>();
  reqs: Req[] = []; nextId = 1; spawnT = 1;
  workT = new Map<Station, number>();
  rash: Figure | null = null; rpos = new THREE.Vector3(0, 0, -1); rgoal: Station | null = null; rstun = 0; rT = 0;
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [370, 665, 965];
    if (level === 2) this.thresholds = [345, 645, 920];
  }
  setup() {
    const G = this.G;
    G.addFloor({ x: 0, z: 0, w: 20, d: 10, color: '#ffe8f1' });
    this.counter = G.addStation(new Station('st_counter', -8.4, 1.2, 1.6, 1.4, '#ff6b9a', 0.9));
    this.counter.setSign('📱 מכשירים חדשים', '#ff6b9a', '#fff', 2.0, 0.42); this.counter.cap = 3; this.counter.data.takeable = true;
    const pos: Record<Step, [number, number]> = { dhcp: [-5.2, -3.6], dns: [-1.2, -3.6], tcp: [2.8, -3.6], tls: [2.8, 3.4] };
    (Object.keys(STEP) as Step[]).forEach((k) => {
      const S = STEP[k];
      const s = G.addStation(new Station('st_' + k, pos[k][0], pos[k][1], 1.8, 1.2, S.c, 0.9, S.model));
      s.setSign(`${S.icon} ${S.he}`, S.c, '#fff', 2.1, 0.4);
      s.data.takeable = true;
      s.accept = (it, p) => this.toStep(k, s, it, p);
      s.canWork = () => this.needsWork(k, s);
      s.work = (p, dt) => this.doWork(k, s, p, dt);
      this.st.set(k, s);
    });
    const kinds: Kind[] = this.level === 0 ? ['web'] : ['web', 'mail', 'call'];
    const dpos: Record<Kind, [number, number, string]> = { web: [8.4, -2.6, 'st_house'], mail: [8.4, 0.6, 'st_mailbox'], call: [8.4, 3.6, 'st_speaker'] };
    for (const k of kinds) {
      const K = KIND[k];
      const d = G.addStation(new Station('dest', dpos[k][0], dpos[k][1], 1.5, 1.4, K.c, 1.0, dpos[k][2]));
      d.setSign(`${K.icon} ${K.dest}`, K.c, '#fff', 2.2, 0.42);
      d.accept = (it, p) => this.toDest(k, d, it, p);
      this.dests.set(k, d);
    }
    if (this.level === 2) {
      this.rash = figure('ru_raashan', '#8e6cff', '#fff4e0');
      this.rash.root.position.copy(this.rpos);
      G.scene.add(this.rash.root);
    }
    G.addDeco(deco('env_flag', '#ff6b9a'), -9.4, 4.3, 0, 0);
    G.addDeco(deco('env_tree'), 6.0, 4.4, 0, 0.4);
  }
  R(it: Item) { return this.reqs.find((r) => r.it === it); }
  label(r: Req) {
    const K = KIND[r.kind];
    const marks = K.chain.map((s) => (r.done.includes(s) ? '✔' : '·')).join('');
    return `${K.icon} ${r.kind === 'call' ? 'call' : r.site} ${marks}`;
  }
  newReq(force?: Kind): Req | null {
    const G = this.G;
    if (this.counter.hold.length >= this.counter.cap && !force) return null;
    const kind: Kind = force ?? (this.level === 0 ? 'web' : pick(['web', 'web', 'mail', 'call'] as Kind[]));
    const it = new Item('it_page', KIND[kind].c, '');
    const max = (kind === 'web' ? 75 : 60) * G.timeMul;
    const r: Req = { id: this.nextId++, kind, site: pick(SITES), done: [], t: max, max, it };
    it.data.req = r.id;
    it.setText(this.label(r));
    G.addItem(it, this.counter.x, this.counter.z, this.counter.topY); G.rest(it, this.counter);
    this.reqs.push(r);
    sfx('pop');
    return r;
  }
  next(r: Req): Step | null { return KIND[r.kind].chain.find((s) => !r.done.includes(s)) ?? null; }
  why(r: Req, k: Step): string {
    const K = KIND[r.kind];
    if (!K.chain.includes(k)) return k === 'tcp' ? 'שיחה חיה עובדת ב-UDP: בלי לחיצת יד' : k === 'tls' ? 'המנעול כאן רק לדפי HTTPS' : 'לא צריך את זה';
    if (r.done.includes(k)) return 'כבר עברנו כאן';
    const n = this.next(r);
    if (n === 'dhcp') return 'בלי כתובת IP אי אפשר לדבר עם אף אחד: קודם DHCP';
    if (n === 'dns') return 'עוד לא יודעים את כתובת ה-IP של האתר: קודם DNS';
    if (n === 'tcp') return 'קודם פותחים חיבור: לחיצת יד TCP';
    return 'הסדר לא נכון';
  }
  toStep(k: Step, s: Station, it: Item, _p: Player | null): boolean {
    const r = this.R(it);
    if (!r) return false;
    if (s.hold.length) { this.G.bad(new THREE.Vector3(s.x, 0, s.z), -1, 'התחנה תפוסה'); return false; }
    if (this.next(r) !== k) { this.G.bad(new THREE.Vector3(s.x, 0, s.z), -4, this.why(r, k)); return false; }
    this.G.rest(it, s);
    sfx('drop');
    return true;
  }
  needsWork(k: Step, s: Station) { const it = s.hold[0]; const r = it && this.R(it); return !!r && this.next(r) === k; }
  doWork(k: Step, s: Station, p: Player, dt: number) {
    const it = s.hold[0]; const r = it && this.R(it);
    if (!r || this.next(r) !== k) return;
    const t = (this.workT.get(s) ?? 0) + dt * p.workMul;
    this.workT.set(s, t); s.progress = t / 1.1;
    if (t < 1.1) return;
    this.workT.set(s, 0); s.progress = -1;
    r.done.push(k);
    it.setText(this.label(r));
    const at = new THREE.Vector3(s.x, 0, s.z);
    this.G.addScore(5, at);
    const msg = k === 'dhcp' ? 'IP: 192.168.1.' + (20 + r.id % 200) : k === 'dns' ? `${r.kind === 'call' ? 'call.app' : r.site} = 93.184.${r.id % 250}.7` : k === 'tcp' ? 'SYN · SYN-ACK · ACK' : '🔒 מוצפן';
    this.G.popAt(msg, at.clone().setY(2.4), STEP[k].c);
    sfx('stamp');
    this.G.emit('stamp', k);
  }
  toDest(k: Kind, d: Station, it: Item, p: Player | null): boolean {
    const r = this.R(it);
    const at = new THREE.Vector3(d.x, 0, d.z);
    if (!r) return false;
    if (r.kind !== k) { this.G.bad(at, -4, `זה ${KIND[r.kind].he}: ל${KIND[r.kind].dest}`); return false; }
    const n = this.next(r);
    if (n) { this.G.bad(at, -4, this.why(r, n)); return false; }
    this.G.removeItem(it);
    this.reqs = this.reqs.filter((x) => x !== r);
    this.G.good(at, k === 'web' ? 34 : 28, k === 'web' ? '🌐 הדף נטען!' : k === 'mail' ? '✉ נשלח ב-SMTP' : '🎥 השיחה עלתה ב-UDP');
    if (p) p.delivered++;
    this.G.emit('done', r);
    return true;
  }
  update(dt: number) {
    const G = this.G;
    for (const [s] of this.workT) if (!G.players.some((p) => p.working === s)) { this.workT.set(s, 0); s.progress = -1; }
    if (G.tutorial) return;
    this.spawnT -= dt;
    if (this.spawnT <= 0) { this.newReq(); this.spawnT = 10 / G.scaleK() * (0.8 + Math.random() * 0.4); }
    for (const r of this.reqs) {
      r.t -= dt;
      if (r.t <= 0) { G.bad(r.it.pos.clone().setY(0), -8, `${KIND[r.kind].icon} המשתמש התייאש`); if (!r.it.dead) G.removeItem(r.it); }
    }
    this.reqs = this.reqs.filter((r) => r.t > 0);
    if (this.rash) this.updateRash(dt);
  }
  updateRash(dt: number) {
    const G = this.G, f = this.rash!;
    const t = performance.now() / 1000;
    f.rig.parts.Body.position.y = f.rig.rest.Body.y + Math.abs(Math.sin(t * 4)) * 0.08;
    if (this.rstun > 0) { this.rstun -= dt; f.root.rotation.y += dt * 8; return; }
    for (const p of G.players) {
      if (p.dashT > 0 && p.pos.distanceTo(this.rpos) < 1.1) {
        this.rstun = 4; this.rgoal = null; sfx('bump');
        G.addScore(6); G.popAt('😵 רעשן ברח!', this.rpos.clone().setY(2), '#8e6cff');
        const away = this.rpos.clone().sub(p.pos).setY(0).normalize().multiplyScalar(1.6);
        this.rpos.add(away); this.rpos.x = THREE.MathUtils.clamp(this.rpos.x, -9, 9); this.rpos.z = THREE.MathUtils.clamp(this.rpos.z, -4.5, 4.5);
        f.root.position.copy(this.rpos);
        return;
      }
    }
    this.rT -= dt;
    if (!this.rgoal || this.rT <= 0) {
      const busy = [...this.st.values()].filter((s) => s.hold.length);
      this.rgoal = busy.length && Math.random() < 0.7 ? pick(busy) : pick([...this.st.values()]);
      this.rT = 7;
    }
    const g = this.rgoal;
    const target = new THREE.Vector3(g.x, 0, g.z + (g.z < 0 ? 1.3 : -1.3));
    const d = target.clone().sub(this.rpos); d.y = 0;
    if (d.length() > 0.2) {
      d.normalize();
      this.rpos.addScaledVector(d, dt * 1.6);
      f.root.rotation.y = Math.atan2(d.x, d.z);
    } else if (g.hold.length) {
      const it = g.hold[0], r = this.R(it);
      if (r && r.done.length) {
        r.done = [];
        it.setText(this.label(r));
        G.bad(new THREE.Vector3(g.x, 0, g.z), -6, '🌩 רעשן ערבב את הבקשה: מתחילים מחדש');
        it.on = null; g.hold = []; G.rest(it, this.counter.hold.length < 4 ? this.counter : g);
      }
      this.rgoal = null;
    }
    f.root.position.copy(this.rpos);
  }
  lost(it: Item) {
    const r = this.R(it);
    if (!r) return;
    this.G.bad(it.pos.clone().setY(0), -6, 'בקשה נפלה!');
    this.reqs = this.reqs.filter((x) => x !== r);
  }
  orders(): OrderView[] {
    return this.reqs.slice().sort((a, b) => a.t - b.t).slice(0, 6).map((r) => {
      const n = this.next(r);
      return { id: r.id, icon: KIND[r.kind].icon, text: this.label(r), sub: n ? `הבא: ${STEP[n].icon} ${STEP[n].he}` : `ל${KIND[r.kind].dest}`, t: r.t, max: r.max, color: KIND[r.kind].c };
    });
  }
  status() { return this.level === 0 ? 'דף אינטרנט: DHCP ← DNS ← TCP ← HTTPS ← שרת 443' : this.level === 1 ? 'מייל: בלי מנעול, לשרת 25 · שיחת וידאו: UDP, בלי לחיצת יד' : '🌩 רעשן מערבב בקשות שעומדות בתחנות: דאש עליו!'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    const free = (it: Item) => !it.dead && !it.holder && (!it.claim || it.claim === b);
    const busy = (s: Station) => G.players.some((p) => p !== b && p.working === s);
    if (b.carry) {
      const r = this.R(b.carry);
      if (!r) return { k: 'floor', x: b.pos.x, z: b.pos.z };
      const n = this.next(r);
      if (!n) return { k: 'drop', st: this.dests.get(r.kind)! };
      const s = this.st.get(n)!;
      return s.hold.length ? { k: 'goto', x: s.x + 1.6, z: s.z + (s.z < 0 ? 1.4 : -1.4) } : { k: 'drop', st: s };
    }
    if (this.rash && this.rstun <= 0 && this.rgoal && this.rgoal.hold.length && b.pos.distanceTo(this.rpos) < 4) return { k: 'goto', x: this.rpos.x, z: this.rpos.z };
    for (const [k, s] of this.st) if (this.needsWork(k, s) && !busy(s)) return { k: 'work', st: s };
    for (const s of this.st.values()) { const it = s.hold[0]; const r = it && this.R(it); if (r && free(it) && this.next(r) !== (Object.keys(STEP) as Step[]).find((k) => this.st.get(k) === s)) { const n = this.next(r); if (!n || !this.st.get(n)!.hold.length) return { k: 'pick', it }; } }
    const loose = G.items.find((i) => free(i) && !i.on && this.R(i));
    if (loose) return { k: 'pick', it: loose };
    const fresh = this.counter.hold.find((i) => free(i) && !this.st.get('dhcp')!.hold.length);
    if (fresh) return { k: 'pick', it: fresh };
    return { k: 'goto', x: -2, z: 0.6 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let stamps = 0, done = 0;
    G.on('stamp', () => stamps++); G.on('done', () => done++);
    await T.say('הגעתם למרכזייה! אני נוגה, הטכנאית של עננה. כאן הכול מתחבר: כל מה שלמדתם בכל האיים קורה בכל פעם שמישהו פותח אתר.');
    await T.say('מכשיר חדש רוצה לגלוש ל-anana.co.il. מה הוא צריך קודם? כתובת IP! לכן התחנה הראשונה היא DHCP.');
    const r = this.newReq('web')!;
    r.site = 'anana.co.il'; r.it.setText(this.label(r));
    await T.task('קחו את הבקשה מהדלפק לתחנת ה-DHCP 🚡 והחזיקו "עבודה".', () => stamps >= 1, () => (r.done.length ? this.st.get('dns')! : this.st.get('dhcp')!).obj.position.clone());
    await T.ask({ q: 'יש למכשיר כתובת IP. מה השלב הבא כדי להגיע ל-anana.co.il?', a: ['DNS: לגלות את כתובת ה-IP של האתר', 'HTTPS: להצפין', 'לשלוח מייל', 'לכבות ולהדליק'], c: 0, e: 'אנחנו יודעים רק את השם. DNS מתרגם שם לכתובת IP.' });
    await T.task('עכשיו DNS 📚, אחריו לחיצת יד TCP 🤝, אחריו המנעול של HTTPS 🔒, ובסוף לשרת 443.', () => done >= 1, () => { const n = this.next(r); return (n ? this.st.get(n)! : this.dests.get('web')!).obj.position.clone(); });
    await T.ask({ q: 'למה שיחת וידאו לא עוברת בלחיצת יד TCP?', a: ['היא עובדת ב-UDP: מהירות חשובה יותר מאישורים', 'כי היא מוצפנת', 'כי אין לה כתובת IP', 'כי היא משתמשת ב-FTP'], c: 0, e: 'שידור חי לא מחכה לאישורים: UDP.' });
    await T.say('זהו, צוות. במשמרת הזאת הכול ביחד, ורעשן מסתובב פה. בהצלחה!');
  }
}

export const island11: IslandDef = {
  n: 11, name: 'המרכזייה', topic: 'הכול יחד: DHCP, DNS, TCP, HTTPS', punch: 'מסלול שלם בסדר הנכון',
  ruler: { model: 'ru_noga', name: 'נוגה', title: 'הטכנאית של עננה', color: '#ff6b9a' },
  music: 'final', sky: ['#ffc8dc', '#fff0d6'], color: '#ff6b9a',
  levels: ['דף אינטרנט: המסלול המלא', 'גם מייל ושיחות וידאו', 'רעשן מערבב בקשות'],
  perk: 'throw',
  card: { title: 'מה קורה כשגולשים', text: 'DHCP נותן כתובת, DNS מתרגם את השם, TCP פותח חיבור בלחיצת יד, HTTPS מצפין, והבקשה מגיעה לשרת בפורט 443. כל זה בפחות משנייה.' },
  quiz: [
    { q: 'מחשב חדש רוצה לגלוש לאתר. מה קורה ראשון?', a: ['DHCP נותן לו כתובת IP', 'DNS מתרגם את השם', 'לחיצת יד TCP', 'הצפנת HTTPS'], c: 0 },
    { q: 'מה התפקיד של DNS?', a: ['לתרגם שם אתר לכתובת IP', 'לחלק כתובות IP', 'להצפין', 'לשלוח מיילים'], c: 0 },
    { q: 'איזה פרוטוקול תעבורה מתאים לשיחת וידאו חיה?', a: ['UDP', 'TCP', 'FTP', 'SMTP'], c: 0 },
    { q: 'איזה פרוטוקול תעבורה מתאים להורדת קובץ?', a: ['TCP, כי כל חלק חייב להגיע', 'UDP, כי הוא מהיר', 'DNS', 'DHCP'], c: 0 },
    { q: 'גלישה מאובטחת לאתר עוברת בפורט:', a: ['443', '80', '25', '53'], c: 0 },
    { q: 'מה ההבדל בין HTTP ל-HTTPS?', a: ['HTTPS מוצפן', 'HTTPS מהיר יותר', 'HTTP רק לתמונות', 'אין הבדל'], c: 0 },
    { q: 'DNS משתמש בדרך כלל בפורט:', a: ['53', '67', '110', '21'], c: 0 },
    { q: 'מה תפקיד מספר הפורט?', a: ['לזהות לאיזה שירות (תוכנה) ההודעה שייכת', 'לזהות את המחשב ברשת', 'לזהות את הכבל', 'להצפין את ההודעה'], c: 0 },
    { q: 'איזה פרוטוקול שולח מייל?', a: ['SMTP', 'IMAP', 'POP3', 'HTTP'], c: 0 },
    { q: 'בלחיצת יד משולשת, מה הסדר?', a: ['SYN, SYN-ACK, ACK', 'ACK, SYN, FIN', 'SYN, ACK, SYN-ACK', 'GET, OK, ACK'], c: 0 },
  ],
  make: (G, level) => new Hub(G, level),
};
