/**
 * Island 1: the harbour of numbered docks (ports). Crates arrive by ship; each goes to the dock of its port number.
 * Silver: every delivered crate sends back a reply with a source port that must reach the right browser tab (socket).
 * Gold: crates name only the service (you must know the port), docks are across a gap with one bridge, and three
 * tabs share each house (multiplexing).
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco } from '../core/art';
import { sfx } from '../core/audio';

const SERVICES = [
  { port: 80, name: 'HTTP', icon: '🌐', color: '#4c9be8' },
  { port: 443, name: 'HTTPS', icon: '🔒', color: '#16b3a3' },
  { port: 53, name: 'DNS', icon: '📖', color: '#b07cf0' },
  { port: 25, name: 'SMTP', icon: '✉️', color: '#ff8a5b' },
  { port: 21, name: 'FTP', icon: '📦', color: '#e0a321' },
  { port: 22, name: 'SSH', icon: '🗝️', color: '#7a8597' },
];

class Port implements IslandLogic {
  duration = 180;
  thresholds: [number, number, number] = [220, 410, 600];
  rulerAt: [number, number, number] = [-8.2, -2.2, 60];
  spawns: [number, number][] = [[-3, -1], [-1, -1], [1, -1], [3, -1]];
  pier!: Station;
  docks: Station[] = [];
  houses: Station[] = [];
  spawnT = 2;
  crateLife = 42;
  replies: Item[] = [];
  tabs = new Map<Station, number[]>();
  constructor(public G: Shift, public level: number) {
    if (level === 2) { this.thresholds = [270, 490, 705]; this.crateLife = 46; }
    if (level === 1) this.thresholds = [270, 490, 680];
  }

  setup() {
    const G = this.G, L = this.level;
    const gap = L >= 1;
    G.addFloor({ x: 0, z: gap ? -1.2 : 0, w: 19, d: gap ? 7.6 : 10, color: '#cfe8b8' });
    if (gap) {
      G.addFloor({ x: 0, z: 4.1, w: 19, d: 2.4, color: '#e9d6b5' });
      const bridges = L === 2 ? [0] : [-4.5, 4.5];
      for (const bx of bridges) {
        const b = G.addFloor({ x: bx, z: 2.6, w: 1.6, d: 1.0, color: '#c99a6b' });
        void b;
      }
    }
    // pier where the ship unloads
    this.pier = G.addStation(new Station('st_dock', -6.3, -3.5, 3.0, 1.5, '#ffc94a', 0.35));
    this.pier.cap = 5; this.pier.topY = 0.35;
    this.pier.setSign('מזח הפריקה', '#ffc94a', '#2a2036', 1.4, 0.42);
    const ship = deco('st_ship', '#ff8a7a');
    G.addDeco(ship, -6.3, -5.6, 0);
    // docks
    const sv = L === 2 ? SERVICES : SERVICES.slice(0, L === 1 ? 5 : 4);
    const n = sv.length;
    const zDock = gap ? 4.3 : 4.0;
    sv.forEach((s, i) => {
      const x = (i - (n - 1) / 2) * (17 / n);
      const st = G.addStation(new Station('st_dock', x, zDock, 2.2, 1.3, s.color, 0.35));
      st.data.svc = s;
      st.setSign(L === 2 ? String(s.port) : `${s.port} ${s.name}`, s.color, '#ffffff', 1.5, 0.45);
      st.accept = (it, p) => this.deliver(st, it, p);
      this.docks.push(st);
    });
    // houses (browser tabs) for replies
    if (L >= 1) {
      const names = ['בית א', 'בית ב', 'בית ג'];
      [1.2, 4.6, 8.0].forEach((x, i) => {
        const h = G.addStation(new Station('st_house', x, -3.9, 1.8, 1.4, ['#ff8a7a', '#4cc3b5', '#b9a6ff'][i], 1.0));
        h.data.name = names[i];
        const tabs = L === 2 ? [52000 + i * 7 + 1, 52000 + i * 7 + 2, 52000 + i * 7 + 3] : [52000 + i * 11 + 1];
        this.tabs.set(h, tabs);
        h.setSign(tabs.join(' · '), '#ffffff', '#2a2036', 2.4, 0.4);
        h.accept = (it, p) => this.reply(h, it, p);
        this.houses.push(h);
      });
    }
    // decor
    G.addDeco(deco('env_lamp'), -9, 2.5, 0, 0.3);
    G.addDeco(deco('env_flag', '#ffc94a'), 9, -2.5, 0, 0.3);
    G.addDeco(deco('env_crane', '#ffc94a'), -9.2, -4.9, 0);
  }

  newCrate(svc = pick(this.docks).data.svc as typeof SERVICES[number], force = false) {
    if (!force && this.pier.hold.length >= this.pier.cap) return null;
    const L = this.level;
    const txt = L === 2 ? svc.name : L === 1 ? String(svc.port) : `${svc.icon}${svc.port}`;
    const it = new Item('it_crate', L === 0 ? svc.color : '#d9a66b', txt);
    it.data.svc = svc; it.data.t = this.crateLife * this.G.timeMul; it.data.max = it.data.t;
    if (this.houses.length) { const h = pick(this.houses); it.data.house = h; it.data.src = pick(this.tabs.get(h)!); }
    this.G.addItem(it, this.pier.x, this.pier.z, this.pier.topY);
    this.G.rest(it, this.pier);
    return it;
  }

  deliver(st: Station, it: Item, p: Player | null): boolean {
    const svc = it.data.svc as typeof SERVICES[number] | undefined;
    if (!svc || it.data.reply) { this.G.bad(new THREE.Vector3(st.x, 0, st.z), -3, 'זו תשובה, היא חוזרת לבית!'); return false; }
    if (svc.port !== (st.data.svc as typeof SERVICES[number]).port) {
      this.G.bad(new THREE.Vector3(st.x, 0, st.z), -5, `פורט ${svc.port}, לא ${(st.data.svc as typeof SERVICES[number]).port}`);
      return false;
    }
    this.G.removeItem(it);
    this.G.good(new THREE.Vector3(st.x, 0, st.z), 20);
    if (p) p.delivered++;
    this.G.emit('delivered', { port: svc.port, st });
    if (this.level >= 1 && it.data.house) {
      // reply crate appears on the dock after a moment
      setTimeout(() => {
        if (this.G.ended) return;
        const r = new Item('it_crate', '#fff4e0', String(it.data.src));
        r.data.reply = true; r.data.house = it.data.house; r.data.src = it.data.src; r.data.t = 40 * this.G.timeMul; r.data.max = r.data.t;
        r.setText('↩' + it.data.src, '#ffe9a8');
        this.G.addItem(r, st.x, st.z, st.topY);
        this.G.rest(r, st);
        st.data.takeable = true;
        this.replies.push(r);
        sfx('pop');
      }, 900);
    }
    return true;
  }
  reply(h: Station, it: Item, p: Player | null): boolean {
    if (!it.data.reply) { this.G.bad(new THREE.Vector3(h.x, 0, h.z), -3, 'בקשות הולכות לרציפים'); return false; }
    const tabs = this.tabs.get(h)!;
    if (!tabs.includes(it.data.src as number)) { this.G.bad(new THREE.Vector3(h.x, 0, h.z), -5, `לשונית ${it.data.src} לא כאן`); return false; }
    this.G.removeItem(it);
    this.G.good(new THREE.Vector3(h.x, 0, h.z), 15, '↩ הגיע ללשונית');
    if (p) p.delivered++;
    this.G.emit('replied', it);
    return true;
  }

  update(dt: number) {
    const G = this.G;
    if (!G.tutorial) {
      this.spawnT -= dt;
      const rate = (this.level === 0 ? 4.6 : this.level === 1 ? 5.2 : 4.8) / G.scaleK();
      if (this.spawnT <= 0) { this.newCrate(); this.spawnT = rate * (0.8 + Math.random() * 0.4); if (G.left > G.logic.duration - 6) this.spawnT *= 0.6; }
    }
    for (const it of G.items) {
      if (it.dead || it.data.t === undefined || G.tutorial) continue;
      if (it.holder) continue; // the clock pauses while somebody carries it
      it.data.t = (it.data.t as number) - dt;
      if ((it.data.t as number) <= 0) { G.bad(it.pos.clone(), -10, it.data.reply ? 'התשובה לא הגיעה' : 'הבקשה נכשלה'); G.removeItem(it); }
    }
  }
  lost(it: Item) { if (it.data.svc || it.data.reply) this.G.bad(it.pos.clone().setY(0), -5, 'נפל לעננים'); }
  orders(): OrderView[] {
    const list = this.G.items.filter((i) => !i.dead && i.data.t !== undefined).sort((a, b) => (a.data.t as number) - (b.data.t as number)).slice(0, 7);
    return list.map((i) => {
      const s = i.data.svc as typeof SERVICES[number] | undefined;
      return i.data.reply
        ? { id: i.id, icon: '↩', text: String(i.data.src), sub: (i.data.house as Station).data.name as string, t: i.data.t as number, max: i.data.max as number, color: '#ffe9a8' }
        : { id: i.id, icon: s!.icon, text: this.level === 2 ? s!.name : String(s!.port), t: i.data.t as number, max: i.data.max as number, color: s!.color };
    });
  }
  botGoal(b: Player): Goal | null {
    const G = this.G;
    if (b.carry) {
      const it = b.carry;
      if (it.data.reply) { const h = this.houses.find((x) => (this.tabs.get(x) ?? []).includes(it.data.src as number)); return h ? { k: 'drop', st: h } : null; }
      const svc = it.data.svc as typeof SERVICES[number] | undefined;
      const d = svc && this.docks.find((x) => (x.data.svc as typeof SERVICES[number]).port === svc.port);
      return d ? { k: 'drop', st: d } : { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const free = G.items.filter((i) => !i.dead && !i.holder && !i.flying && (!i.claim || i.claim === b) && (i.data.svc || i.data.reply));
    if (!free.length) return { k: 'goto', x: this.pier.x + 1.5, z: this.pier.z + 1.6 };
    free.sort((a, c) => ((a.data.t as number) - (c.data.t as number)) * 0.3 + a.pos.distanceTo(b.pos) - c.pos.distanceTo(b.pos));
    return { k: 'pick', it: free[0] };
  }
  status() { return this.level === 0 ? 'הביאו כל ארגז לרציף עם אותו מספר פורט' : this.level === 1 ? 'ארגזים לרציפים · תשובות ↩ חוזרות ללשונית עם פורט המקור' : 'רק שם השירות על הארגז: איזה פורט? · 3 לשוניות בכל בית'; }

  async lesson(T: Tutor) {
    const G = this.G;
    let delivered = 0;
    G.on('delivered', () => delivered++);
    await T.say('ברוכים הבאים לנמל הרציפים! אני המלכה פורטה. ספינות מביאות לכאן ארגזים לכל השירותים של העיר.');
    await T.say('כתובת IP מביאה את הארגז לבניין הנכון, כלומר לנמל. אבל בנמל יש הרבה רציפים. מספר הפורט אומר לאיזה שירות הארגז שייך, כמו מספר דירה בבניין.');
    const c1 = this.newCrate(this.docks[0].data.svc as typeof SERVICES[number], true)!;
    await T.task('תפסו את הארגז שעל המזח (מקש "תפוס").', () => !!c1.holder || c1.dead, () => c1.pos.clone());
    await T.task('הביאו אותו לרציף 80 ולחצו שוב "תפוס" כדי להניח.', () => delivered >= 1, () => this.docks[0].obj.position.clone());
    await T.say('מצוין! פורט 80 הוא HTTP: דפי אינטרנט. מספר פורט הוא מספר של 16 ביט, ולכן יש 65,536 אפשרויות: מ-0 עד 65535.');
    await T.ask({ q: 'כמה ביטים יש במספר פורט?', a: ['16', '8', '32', '48'], c: 0, e: '16 ביט: מספרים מ-0 עד 65535.' });
    await T.say('הפורטים 0 עד 1023 הם "פורטים מוכרים" (Well Known) של שירותים חשובים: 80 HTTP, 443 HTTPS, 53 DNS, 25 SMTP, 21 FTP, 22 SSH. מ-1024 עד 49151 רשומים, ומ-49152 ומעלה דינמיים.');
    const c2 = this.newCrate(this.docks[1].data.svc as typeof SERVICES[number], true)!;
    await T.task('עכשיו זריקה: החזיקו "תפוס" ושחררו לכיוון הרציף. הביאו את הארגז לרציף 443.', () => delivered >= 2, () => (c2.dead ? this.docks[1].obj.position.clone() : c2.pos.clone()));
    await T.ask({ q: '"פורט 80" של שרת אינטרנט הוא:', a: ['מספר שמזהה את השירות בתוך ההודעה', 'חור פיזי במתג שמכניסים אליו כבל', 'כתובת המחשב ברשת', 'סוג של כבל רשת'], c: 0, e: 'זה פורט לוגי: מספר שכתוב בהודעה. לא לבלבל עם פורט פיזי בקיר או במתג.' });
    await T.say('כשהדפדפן שולח בקשה, הוא מצמיד גם פורט מקור: מספר זמני מהטווח הדינמי (49152 ומעלה). כך התשובה יודעת לחזור ללשונית הנכונה.');
    await T.ask({ q: 'השלימו: שקע (Socket) = כתובת IP + ______', a: ['פורט', 'כתובת MAC', 'שם האתר', 'מסכת רשת'], c: 0, e: 'שקע = כתובת IP ופורט. שתי לשוניות לאותו אתר נבדלות בפורט המקור.' });
    await T.say('בעיר שלכם אפשר לראות את כל החיבורים הפתוחים עם הפקודה netstat -n: כתובת ופורט אצלכם, וכתובת ופורט בצד השני.');
    await T.say('המשמרת מתחילה! הארגזים יגיעו מהר. עבדו יחד: אחד מוריד מהמזח, אחד רץ לרציפים, ואפשר גם לזרוק לחבר.');
  }
}

export const island1: IslandDef = {
  n: 1, name: 'נמל הרציפים', topic: 'פורטים', punch: 'משלוח כאוטי',
  ruler: { model: 'ru_porta', name: 'המלכה פורטה', title: 'שליטת הנמל', color: '#1f6fb5' },
  music: 'harbor', sky: ['#8fd0f5', '#ffe6c9'], color: '#4c9be8',
  levels: ['ארגז לרציף עם אותו מספר', 'גם תשובות חוזרות ללשונית עם פורט המקור', 'רק שם השירות על הארגז, גשר אחד, 3 לשוניות'],
  perk: 'speed',
  card: { title: 'פורט מקור', text: 'הדפדפן בוחר פורט מקור זמני (49152 ומעלה) לכל חיבור. כך שתי לשוניות לאותו אתר מקבלות כל אחת את התשובה שלה.' },
  quiz: [
    { q: 'כמה ביטים יש במספר פורט?', a: ['16', '8', '32', '48'], c: 0 },
    { q: 'מה טווח הפורטים המוכרים (Well Known)?', a: ['0-1023', '1024-49151', '49152-65535', '0-65535'], c: 0 },
    { q: 'איזה פורט מקור יקבל דפדפן בדרך כלל?', a: ['מספר זמני גדול מ-49152', 'פורט 80, כמו השרת', 'פורט 443 תמיד', 'פורט 0'], c: 0 },
    { q: 'השלימו: שקע (Socket) = כתובת IP + ______', a: ['פורט', 'כתובת MAC', 'מסכה', 'שם מחשב'], c: 0 },
    { q: 'שתי לשוניות פתוחות לאותו אתר ואותו פורט 80. מה מבדיל ביניהן?', a: ['פורט המקור', 'כתובת ה-MAC', 'כתובת ה-IP של השרת', 'שום דבר'], c: 0 },
    { q: 'איזה שירות עובד בפורט 80?', a: ['HTTP', 'HTTPS', 'DNS', 'FTP'], c: 0 },
    { q: 'פורט 443 הוא של:', a: ['HTTPS', 'HTTP', 'SMTP', 'SSH'], c: 0 },
    { q: 'פורט 53 הוא של:', a: ['DNS', 'FTP', 'HTTP', 'Telnet'], c: 0 },
    { q: '"פורט 80" של שרת אינטרנט הוא:', a: ['מספר לוגי שמזהה שירות', 'חור פיזי במתג', 'כתובת המחשב', 'כבל רשת'], c: 0 },
    { q: 'מה מציגה הפקודה netstat -n?', a: ['חיבורים פעילים עם כתובות ופורטים במספרים', 'את טבלת ה-ARP', 'את מהירות הרשת', 'את שמות כל האתרים בעולם'], c: 0 },
    { q: 'ב-netstat רואים 192.168.1.25:52001 מול 172.217.16.164:443. מה השירות?', a: ['HTTPS', 'DNS', 'SMTP', 'FTP'], c: 0 },
    { q: 'מה עושה פורט היעד בהודעה?', a: ['מצביע על השירות (היישום) בשרת', 'מצביע על המתג', 'קובע את מהירות השליחה', 'מצפין את המידע'], c: 0 },
  ],
  make: (G, level) => new Port(G, level),
};
