/**
 * Island 3: the segment rail (TCP segmentation, sequence numbers, ACK, retransmission, duplicates, flow control).
 * The sender cuts a message into numbered cars that ride a rail; gusts blow some off. The team places cars on the
 * assembly table in their numbered slots, rings the ACK bell, bins duplicates, and assembles the full message.
 * Silver: cars come out of order and messages are longer. Gold: a send window: no ACK, no new cars.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { shuffle } from '../game/tutor';
import { deco, label } from '../core/art';
import { sfx } from '../core/audio';

const COLORS = ['#ff8a7a', '#4cc3b5', '#ffc94a', '#b9a6ff', '#7fcf8a', '#ff9ad5'];
const RAIL_Z = -3.4, RAIL_X0 = -8.2, RAIL_X1 = 6.2, GUST_X = -1;

interface SegState { seq: number; sent: number; acked: boolean; onTable: boolean; inFlight: number }

class Rail implements IslandLogic {
  duration = 190;
  thresholds: [number, number, number] = [195, 365, 520];
  rulerAt: [number, number, number] = [-9.2, 1.0, 80];
  spawns: [number, number][] = [[2, 0.5], [4, 0.5], [0, 2], [6, 2]];
  rail!: Station; table!: Station; bell!: Station; bin!: Station; sender!: Station;
  segs: SegState[] = [];
  n = 4;
  msg = 0;
  sendT = 1.5;
  order: number[] = [];
  slots: (Item | null)[] = [];
  riding: Item[] = [];
  timeout = 13;
  window = 99;
  lossP = 0.22;
  speed = 1.7;
  bellT = 0;
  assembleT = 0;
  word = '';
  constructor(public G: Shift, public level: number) {
    if (level >= 1) { this.thresholds = [210, 390, 560]; this.n = 5; }
    if (level === 2) { this.n = 6; this.window = 3; this.thresholds = [195, 365, 520]; }
  }
  setup() {
    const G = this.G;
    G.addFloor({ x: 0, z: 0, w: 19, d: 9.4, color: '#f3e3c2' });
    this.rail = G.addStation(new Station('st_conveyor', (RAIL_X0 + RAIL_X1) / 2 + 0.4, RAIL_Z, RAIL_X1 - RAIL_X0 + 1.6, 0.9, '#8d97a6', 0.5));
    this.rail.data.takeable = true; this.rail.topY = 0.5;
    for (let x = RAIL_X0; x <= RAIL_X1 + 1; x += 1) G.addDeco(deco('env_rail'), x, RAIL_Z - 0.8, 0);
    this.sender = G.addStation(new Station('st_board', -8.6, -1.6, 1.6, 0.5, '#ffc94a', 1.2));
    this.sender.setSign('השולח', '#ffc94a', '#2a2036', 2.3, 0.42);
    this.table = G.addStation(new Station('st_table', 4.2, 1.6, 3.4, 1.2, '#4cc3b5', 0.85));
    this.table.setSign('שולחן ההרכבה', '#4cc3b5', '#fff', 1.9, 0.42);
    this.table.accept = (it, p) => this.place(it, p);
    this.table.work = (p, dt) => this.assemble(p, dt);
    this.table.canWork = () => this.slots.every((s) => !!s);
    this.bell = G.addStation(new Station('st_lever', 7.6, 1.6, 0.9, 0.9, '#ff8a7a', 0.9));
    this.bell.setSign('🔔 ACK', '#ff8a7a', '#fff', 1.8, 0.4);
    this.bell.work = (p, dt) => this.ring(p, dt);
    this.bell.canWork = () => this.unacked().length > 0;
    this.bin = G.addStation(new Station('st_bin', 8.4, -1.2, 0.9, 0.9, '#8d97a6', 0.9));
    this.bin.setSign('🗑 כפולים', '#ffffff', '#2a2036', 1.7, 0.36);
    this.bin.accept = (it, p) => this.toBin(it, p);
    const gust = label('💨 אזור רוחות', { bg: '#e8f4ff', w: 320, h: 96, scale: 0.4 });
    gust.position.set(GUST_X, 1.6, RAIL_Z); G.scene.add(gust);
    G.addDeco(deco('env_lamp'), -9.3, 3.9, 0, 0.3);
    G.addDeco(deco('env_tree'), 0, 4.0, 0, 0.7);
    this.newMessage();
  }
  newMessage() {
    this.msg++;
    this.segs = Array.from({ length: this.n }, (_, i) => ({ seq: i + 1, sent: -1, acked: false, onTable: false, inFlight: 0 }));
    this.order = this.level >= 1 ? shuffle(this.segs.map((s) => s.seq)) : this.segs.map((s) => s.seq);
    this.slots = Array(this.n).fill(null);
    this.word = ['שלום עננה', 'הודעה חשובה', 'דף הבית', 'תמונה גדולה', 'מכתב לנוגה', 'שיר חדש'][this.msg % 6];
  }
  unacked() { return this.segs.filter((s) => s.onTable && !s.acked); }
  inFlight() { return this.segs.filter((s) => s.sent >= 0 && !s.acked).length; }
  launch(seq: number, again = false) {
    const G = this.G;
    const st = this.segs[seq - 1];
    st.sent = G.time; st.inFlight++;
    const it = new Item('it_segment', COLORS[(this.msg - 1) % COLORS.length], `${seq}/${this.n}${again ? ' ↻' : ''}`);
    it.data.seq = seq; it.data.msg = this.msg; it.data.x = RAIL_X0; it.data.ride = true;
    it.data.blow = !G.tutorial && Math.random() < this.lossP;
    G.addItem(it, RAIL_X0, RAIL_Z, 0.5);
    it.on = this.rail; this.rail.hold.push(it);
    this.riding.push(it);
    if (again) G.popAt('↻ שולח שוב ' + seq, new THREE.Vector3(RAIL_X0, 1.6, RAIL_Z), '#e0a321');
    sfx('pop');
    return it;
  }
  place(it: Item, p: Player | null): boolean {
    const G = this.G;
    const seq = it.data.seq as number | undefined;
    if (!seq) return false;
    if (it.data.msg !== this.msg) { G.bad(it.pos.clone(), -3, 'זה מהודעה קודמת: לפח'); return false; }
    if (this.slots[seq - 1]) { G.bad(it.pos.clone(), -3, `כבר יש ${seq}: כפול לפח`); return false; }
    it.data.ride = false;
    this.slots[seq - 1] = it;
    this.segs[seq - 1].onTable = true;
    G.rest(it, this.table);
    this.layoutTable();
    G.addScore(5, it.pos.clone()); sfx('ok');
    if (p) p.delivered++;
    G.emit('placed', seq);
    return true;
  }
  layoutTable() {
    const n = this.n;
    this.slots.forEach((it, i) => { if (it) it.pos.set(this.table.x + (i - (n - 1) / 2) * (3.0 / n) * -1, this.table.topY, this.table.z); });
  }
  ring(p: Player, dt: number) {
    this.bellT += dt;
    this.bell.progress = this.bellT / 0.5;
    if (this.bellT < 0.5) return;
    this.bellT = 0; this.bell.progress = -1;
    const list = this.unacked();
    if (!list.length) return;
    for (const s of list) s.acked = true;
    const nums = list.map((s) => s.seq).sort((a, b) => a - b).join(',');
    this.G.addScore(3 * list.length, new THREE.Vector3(this.bell.x, 0, this.bell.z));
    this.G.popAt('ACK ' + nums + ' ➜', new THREE.Vector3(this.bell.x, 2.2, this.bell.z), '#16a34a');
    sfx('bell');
    this.G.emit('ack', list.length);
    void p;
  }
  assemble(p: Player, dt: number) {
    this.assembleT += dt;
    this.table.progress = this.assembleT / 1.4;
    if (this.assembleT < 1.4) return;
    this.assembleT = 0; this.table.progress = -1;
    const G = this.G;
    const allAcked = this.segs.every((s) => s.acked);
    for (const it of this.slots) if (it) G.removeItem(it);
    G.good(new THREE.Vector3(this.table.x, 0, this.table.z), allAcked ? 50 : 35, `📨 "${this.word}" הגיעה שלמה!`);
    if (!allAcked) G.popAt('(בלי ACK לכולם השולח עוד מחכה…)', new THREE.Vector3(this.table.x, 2.6, this.table.z), '#e0a321');
    p.delivered++;
    // stray cars of the old message become duplicates
    this.newMessage();
    this.sendT = 1.2;
    G.emit('assembled');
  }
  toBin(it: Item, p: Player | null): boolean {
    const G = this.G;
    const seq = it.data.seq as number | undefined;
    if (!seq) return false;
    const dup = it.data.msg !== this.msg || !!this.slots[seq - 1];
    G.removeItem(it);
    if (dup) { G.addScore(5, new THREE.Vector3(this.bin.x, 0, this.bin.z)); G.popAt('כפול נזרק ✓', new THREE.Vector3(this.bin.x, 1.8, this.bin.z), '#16a34a'); sfx('ok'); if (p) p.delivered++; }
    else { G.bad(new THREE.Vector3(this.bin.x, 0, this.bin.z), -8, `מקטע ${seq} לא היה כפול!`); this.segs[seq - 1].sent = -99; }
    return true;
  }

  update(dt: number) {
    const G = this.G;
    // sender
    if (!G.tutorial) {
      this.sendT -= dt;
      if (this.sendT <= 0) {
        this.sendT = 2.3 / Math.max(0.8, G.scaleK());
        const next = this.order.find((q) => this.segs[q - 1].sent < 0 && this.segs[q - 1].sent !== -99) ?? this.order.find((q) => this.segs[q - 1].sent === -99);
        const due = this.segs.find((s) => s.sent >= 0 && !s.acked && G.time - s.sent > this.timeout * G.timeMul && !this.riding.some((r) => r.data.seq === s.seq && r.data.msg === this.msg));
        if (due) this.launch(due.seq, true);
        else if (next && this.inFlight() < this.window) this.launch(next);
        else if (next && this.inFlight() >= this.window && Math.random() < 0.3) G.popAt('⏸ חלון מלא: מחכים ל-ACK', new THREE.Vector3(RAIL_X0, 2, RAIL_Z), '#e0a321');
      }
    }
    // riding cars
    const end = RAIL_X1;
    const queue = this.riding.filter((r) => !r.dead && r.on === this.rail).sort((a, b) => (b.data.x as number) - (a.data.x as number));
    queue.forEach((it, i) => {
      const stop = end - i * 0.65;
      let x = it.data.x as number;
      x = Math.min(stop, x + this.speed * dt);
      it.data.x = x;
      it.pos.set(x, 0.5, RAIL_Z);
      if (it.data.blow && x > GUST_X) {
        it.data.blow = false;
        this.rail.hold = this.rail.hold.filter((h) => h !== it); it.on = null;
        it.flying = true; it.vel.set(1, 4, -6); it.data.lostByWind = true;
        G.popAt('💨', it.pos.clone().setY(1.5));
      }
    });
    if (queue.length > 6) { const last = queue[queue.length - 1]; if ((last.data.x as number) < end - 3.6) { /* fine */ } }
    this.riding = this.riding.filter((r) => !r.dead && r.on === this.rail);
    this.layoutTable();
    if (!this.bell.canWork!(G.players[0])) { this.bellT = 0; this.bell.progress = -1; }
    if (!G.players.some((p) => p.working === this.table)) { this.assembleT = 0; this.table.progress = -1; }
  }
  lost(it: Item) { if (!it.data.lostByWind && it.data.seq) this.G.bad(it.pos.clone().setY(0), -4, 'נפל'); }
  orders(): OrderView[] {
    const o: OrderView[] = [{ id: 'm', icon: '📨', text: `"${this.word}"`, sub: `${this.slots.filter(Boolean).length}/${this.n} מקטעים`, t: this.slots.filter(Boolean).length, max: this.n, color: COLORS[(this.msg - 1) % COLORS.length] }];
    for (const s of this.segs) {
      const st = s.acked ? '✔ ACK' : s.onTable ? 'על השולחן' : s.sent < 0 ? 'עוד לא נשלח' : 'בדרך';
      o.push({ id: s.seq, icon: String(s.seq), text: st, t: s.acked ? 1 : s.sent >= 0 && !s.onTable ? Math.max(0, 1 - (this.G.time - s.sent) / (this.timeout * this.G.timeMul)) : 1, max: 1, color: s.acked ? '#4cd964' : s.onTable ? '#ffc94a' : '#cfc6d6', ok: s.acked });
    }
    return o;
  }
  status() { return this.level === 0 ? 'קרון ← שולחן במקום של המספר · 🔔 ACK · כפולים לפח · מלא? הרכיבו (עבודה)' : this.level === 1 ? 'הקרונות מגיעים בלי סדר · ההודעות ארוכות יותר' : 'חלון שליחה: בלי ACK השולח עוצר!'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    if (b.carry) {
      const seq = b.carry.data.seq as number | undefined;
      if (!seq) return { k: 'floor', x: b.pos.x, z: b.pos.z };
      const dup = b.carry.data.msg !== this.msg || !!this.slots[seq - 1];
      return { k: 'drop', st: dup ? this.bin : this.table };
    }
    const othersAt = (st: Station) => G.players.some((p) => p !== b && p.working === st);
    if (this.slots.every(Boolean) && !othersAt(this.table)) return { k: 'work', st: this.table };
    if (this.unacked().length >= (this.level === 2 ? 1 : 2) && !othersAt(this.bell)) return { k: 'work', st: this.bell };
    const cars = G.items.filter((i) => !i.dead && !i.holder && !i.flying && i.data.seq && !this.slots.includes(i) && (!i.claim || i.claim === b));
    if (cars.length) { cars.sort((a, c) => (c.pos.x - a.pos.x)); return { k: 'pick', it: cars[0] }; }
    if (this.unacked().length && !othersAt(this.bell)) return { k: 'work', st: this.bell };
    return { k: 'goto', x: 5.6, z: -1.8 };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let placed = 0, acks = 0;
    G.on('placed', () => placed++); G.on('ack', () => acks++);
    await T.say('אני המלכה סגמנטה, מנהלת המסילה. הודעה גדולה לא נשלחת בבת אחת: TCP חותך אותה לחתיכות שנקראות מקטעים (Segments), וממספר כל אחת.');
    this.segs[0].sent = G.time; const c1 = this.launch(1);
    await T.task('קרון 1 נוסע במסילה. כשהוא מגיע לסוף, קחו אותו והניחו על שולחן ההרכבה.', () => placed >= 1, () => (c1.on === this.rail ? c1.pos.clone() : this.table.obj.position.clone()));
    await T.say('על כל מקטע שמגיע, המקבל שולח אישור: ACK. ככה השולח יודע מה הגיע.');
    await T.task('לחצו והחזיקו "עבודה" ליד הפעמון 🔔 כדי לשלוח ACK.', () => acks >= 1, () => this.bell.obj.position.clone());
    await T.ask({ q: 'למה TCP ממספר את המקטעים?', a: ['כדי שהמקבל ירכיב אותם בסדר ויגלה מה חסר', 'כדי להצפין אותם', 'כדי לבחור את הנתב הקרוב', 'כדי שיהיו קטנים יותר'], c: 0, e: 'המספרים מאפשרים לסדר מחדש, לזהות חוסרים ולזרוק כפולים.' });
    this.segs[1].sent = G.time; const c2 = this.launch(2); c2.data.blow = true;
    await T.task('הנה קרון 2… שימו לב לאזור הרוחות!', () => !!c2.dead || !!c2.flying || !!c2.data.lostByWind, () => c2.pos.clone());
    await T.say('קרון 2 נפל! המקבל לא קיבל אותו, אז לא שלח עליו ACK. השולח מחכה זמן קצוב, ואם אין אישור: הוא שולח את המקטע שוב.');
    await T.ask({ q: 'TCP שלח מקטע ולא קיבל עליו ACK בזמן. מה הוא עושה?', a: ['שולח אותו שוב', 'מוותר עליו וממשיך', 'עובר לשלוח ב-UDP', 'מנתק את החיבור מיד'], c: 0, e: 'אין אישור בזמן? שליחה חוזרת. כך TCP אמין.' });
    const c3 = this.launch(2, true);
    await T.task('הנה 2 שוב (↻). הניחו אותו על השולחן במקום שלו.', () => placed >= 2, () => (c3.on === this.rail ? c3.pos.clone() : this.table.obj.position.clone()));
    await T.say('לפעמים מקטע מגיע פעמיים (ה-ACK איחר והשולח שלח שוב). את הכפול זורקים לפח. ובסוף, כשכל המקטעים על השולחן, מרכיבים: האפליקציה מקבלת הודעה שלמה ובסדר.');
    await T.ask({ q: 'נשלחו 5 מקטעים ב-TCP ומקטע 3 אבד. מה תקבל האפליקציה?', a: ['את כל ההודעה, בסדר, אחרי ש-3 יישלח שוב', 'רק את מקטעים 1, 2, 4, 5', 'כלום, ההודעה נמחקת', 'את 3 בסוף, אחרי 5'], c: 0, e: 'TCP משלים את החסר ומסדר: האפליקציה מקבלת הכול בסדר הנכון.' });
    await T.say('במשמרת: אחד אוסף קרונות, אחד על הפעמון, ומי שפנוי מרכיב. בזהב יש "חלון": השולח לא ישלח עוד קרונות לפני שיקבל ACK. קדימה!');
  }
}

export const island3: IslandDef = {
  n: 3, name: 'מסילת המקטעים', topic: 'מקטעים, אישורים ושליחה חוזרת', punch: 'פאזל הרכבה',
  ruler: { model: 'ru_segmenta', name: 'המלכה סגמנטה', title: 'מנהלת המסילה', color: '#1f8a7a' },
  music: 'rail', sky: ['#9fd6ee', '#fff0c9'], color: '#ffc94a',
  levels: ['הרכבה בסדר, אישורים, שליחה חוזרת', 'קרונות בלי סדר, הודעות ארוכות', 'חלון שליחה: בלי ACK אין קרונות חדשים'],
  perk: 'work',
  card: { title: 'בקרת זרימה', text: 'השולח לא מציף את המקבל: הוא שולח רק כמה מקטעים בלי אישור, ומחכה ל-ACK לפני שממשיך. זה נקרא בקרת זרימה.' },
  quiz: [
    { q: 'למה TCP ממספר את המקטעים?', a: ['כדי שהמקבל ירכיב בסדר ויזהה חוסרים', 'כדי להצפין', 'כדי לבחור כתובת', 'כדי לקצר את הדרך'], c: 0 },
    { q: 'TCP שלח מקטע ולא קיבל עליו ACK בזמן. מה הוא עושה?', a: ['שולח אותו שוב', 'מוותר עליו', 'עובר ל-UDP', 'מוחק את כל ההודעה'], c: 0 },
    { q: 'נשלחו 5 מקטעים ב-TCP ומקטע 3 אבד. מה תקבל האפליקציה?', a: ['את כל ההודעה בסדר, אחרי שליחה חוזרת', 'רק 1, 2, 4, 5', 'כלום', 'הודעה בסדר הפוך'], c: 0 },
    { q: 'מה שם יחידת המידע (PDU) של TCP בשכבת התעבורה?', a: ['מקטע (Segment)', 'מסגרת (Frame)', 'חבילה (Packet)', 'ביט'], c: 0 },
    { q: 'מה עושה המקבל עם מקטע שהגיע פעמיים?', a: ['זורק את הכפול', 'מעביר את שניהם לאפליקציה', 'שולח את ההודעה מחדש', 'מנתק את החיבור'], c: 0 },
    { q: 'מה תפקיד ה-ACK?', a: ['אישור שהמידע הגיע', 'בקשה לפתוח אתר', 'הצפנת המידע', 'בחירת פורט'], c: 0 },
    { q: 'בקרת זרימה ב-TCP פירושה:', a: ['השולח לא שולח יותר ממה שהמקבל מספיק לקבל', 'הנתב בוחר את הדרך הקצרה', 'הכבל מעביר מהר יותר', 'השרת מוחק קבצים ישנים'], c: 0 },
    { q: 'איזה תפקיד אינו של שכבת התעבורה?', a: ['בחירת מסלול בין נתבים', 'חלוקה למקטעים והרכבה', 'זיהוי היישום לפי פורט', 'בקרת זרימה ואישורים'], c: 0 },
    { q: 'TCP אמין אבל איטי יותר, ו-UDP:', a: ['מהיר אבל לא אמין', 'אמין ומהיר יותר', 'איטי ולא אמין', 'בכלל לא שולח מידע'], c: 0 },
    { q: 'מה עוזר ל-TCP לשמור על סדר המקטעים?', a: ['מספרי הרצף (Sequence)', 'כתובת ה-MAC', 'שם האתר', 'מסכת הרשת'], c: 0 },
  ],
  make: (G, level) => new Rail(G, level),
};
