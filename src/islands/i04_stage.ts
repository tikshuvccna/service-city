/**
 * Island 4: the live stadium (UDP, real time, VoIP). Voice and video bubbles race along a belt on the beat; toss each
 * into a speaker or a screen while it is fresh. A dropped bubble costs little (UDP does not resend), a late one costs
 * more (the crowd hears an echo). Silver: a TCP recording belt where nothing may be lost. Gold: sort apps to UDP or TCP.
 */
import * as THREE from 'three';
import { Item, Station, type Shift, type Player, type Goal, type OrderView } from '../game/shift';
import type { Tutor } from '../game/tutor';
import type { IslandDef, IslandLogic } from './types';
import { pick } from './types';
import { deco, figure, type Figure } from '../core/art';
import { sfx } from '../core/audio';

const APPS = [
  { t: 'שיחת וידאו', u: true }, { t: 'שיחה קולית', u: true }, { t: 'משחק אונליין', u: true }, { t: 'שידור חי', u: true }, { t: 'שאילתת DNS', u: true },
  { t: 'הורדת קובץ', u: false }, { t: 'מייל', u: false }, { t: 'דף אינטרנט', u: false }, { t: 'העלאת תמונה', u: false }, { t: 'עדכון תוכנה', u: false },
];
const BELT_Z = 1.2, BX0 = -8.5, BX1 = 8.2;

class Stage implements IslandLogic {
  duration = 170;
  thresholds: [number, number, number] = [360, 670, 985];
  rulerAt: [number, number, number] = [8.9, -2.6, -100];
  spawns: [number, number][] = [[-3, -0.6], [3, -0.6], [-1, -0.6], [1, -0.6]];
  belt!: Station; tbelt: Station | null = null;
  speakers: Station[] = []; screens: Station[] = []; archive: Station | null = null; udpGate: Station | null = null;
  beat = 0; bpm = 112; beatN = 0;
  riding: Item[] = [];
  speed = 2.1;
  crowd: Figure[] = [];
  mood = 0;
  constructor(public G: Shift, public level: number) {
    if (level === 1) this.thresholds = [410, 745, 1080];
    if (level === 2) this.thresholds = [385, 720, 1030];
  }
  setup() {
    const G = this.G, L = this.level;
    G.addFloor({ x: 0, z: 0, w: 19, d: 9.6, color: '#efe2ff' });
    G.addDeco(deco('st_stage', '#b9a6ff'), 0, -5.2, 0);
    this.belt = G.addStation(new Station('st_conveyor', 0, BELT_Z, BX1 - BX0 + 0.8, 0.9, '#ff9ad5', 0.5));
    this.belt.data.takeable = true; this.belt.topY = 0.5;
    const booth = G.addStation(new Station('st_counter', BX0 - 0.6, BELT_Z, 1.0, 1.2, '#ff9ad5', 1.1));
    booth.setSign('🎙 אולפן', '#ff9ad5', '#fff', 2.0, 0.4);
    if (L < 2) {
      [-6, 2].forEach((x) => { const s = G.addStation(new Station('st_speaker', x, -3.4, 1.1, 1.0, '#ff6b9a', 1.5)); s.setSign('🔊 קול', '#ff6b9a', '#fff', 2.2, 0.42); s.accept = (it, p) => this.toTarget(s, it, p, 'voice'); this.speakers.push(s); });
      [-2, 6].forEach((x) => { const s = G.addStation(new Station('st_screen', x, -3.4, 1.7, 0.8, '#4c9be8', 1.5)); s.setSign('📺 וידאו', '#4c9be8', '#fff', 2.2, 0.42); s.accept = (it, p) => this.toTarget(s, it, p, 'video'); this.screens.push(s); });
    } else {
      this.udpGate = G.addStation(new Station('st_speaker', -3, -3.4, 2.4, 1.0, '#ff6b9a', 1.5));
      this.udpGate.setSign('⚡ UDP: חי ומהיר', '#ff6b9a', '#fff', 2.2, 0.45);
      this.udpGate.accept = (it, p) => this.sortTo(true, it, p);
    }
    if (L >= 1) {
      this.archive = G.addStation(new Station('st_shelf', L === 2 ? 3.5 : 0, L === 2 ? -3.4 : 3.9, 2.4, 0.8, '#16b3a3', 1.6));
      this.archive.setSign(L === 2 ? '🛡 TCP: אמין ושלם' : '📼 ארכיון ההקלטה (TCP)', '#16b3a3', '#fff', 2.2, 0.42);
      this.archive.accept = (it, p) => (L === 2 ? this.sortTo(false, it, p) : this.toArchive(it, p));
    }
    // the crowd
    for (let i = 0; i < 9; i++) {
      const f = figure('cr_' + ((i % 8) + 1), ['#ff8a7a', '#4cc3b5', '#ffc94a', '#b9a6ff'][i % 4], '#fff4e0');
      const x = -8 + i * 2, z = 4.45;
      if (L >= 1 && Math.abs(x) < 1.6) continue;
      f.root.position.set(x, 0, z); f.root.rotation.y = Math.PI; f.root.scale.setScalar(0.8);
      G.scene.add(f.root); this.crowd.push(f);
      G.walls.push({ x, z, w: 0.7, d: 0.7 });
    }
  }
  onBeat() { return this.beat < 0.2 || this.beat > 0.85; }
  spawn(kind?: 'voice' | 'video' | 'app' | 'rec') {
    const G = this.G, L = this.level;
    const k = kind ?? (L === 2 ? 'app' : Math.random() < 0.5 ? 'voice' : 'video');
    let it: Item;
    if (k === 'voice') it = new Item('it_bubble', '#ff6b9a', '🎤');
    else if (k === 'video') it = new Item('it_bubble', '#4c9be8', '🎥');
    else if (k === 'rec') { it = new Item('it_file', '#16b3a3', '📼'); it.data.rec = true; }
    else { const a = pick(APPS); it = new Item(a.u ? 'it_bubble' : 'it_file', '#ffe9a8', a.t); it.data.app = a; }
    it.data.kind = k; it.data.x = BX0; it.data.z = BELT_Z;
    it.data.life = (k === 'rec' || k === 'app' ? 30 : 6.5) * G.timeMul;
    it.data.max = it.data.life;
    if (k === 'rec' && this.tbelt) it.data.z = this.tbelt.z;
    G.addItem(it, BX0, it.data.z as number, 0.5);
    const belt = k === 'rec' && this.tbelt ? this.tbelt : this.belt;
    it.on = belt; belt.hold.push(it);
    this.riding.push(it);
    return it;
  }
  fresh(it: Item) { return (it.data.life as number) > 0; }
  toTarget(st: Station, it: Item, p: Player | null, want: 'voice' | 'video'): boolean {
    const G = this.G;
    const k = it.data.kind;
    if (k !== 'voice' && k !== 'video') return false;
    const at = new THREE.Vector3(st.x, 0, st.z);
    if (k !== want) { G.bad(at, -3, k === 'voice' ? 'קול הולך לרמקול' : 'וידאו הולך למסך'); return false; }
    G.removeItem(it);
    const onb = this.onBeat();
    G.good(at, 10 + (onb ? 6 : 0), onb ? '🎵 בקצב!' : undefined);
    this.mood = Math.min(1, this.mood + 0.15);
    if (p) p.delivered++;
    G.emit('live');
    return true;
  }
  toArchive(it: Item, p: Player | null): boolean {
    if (!it.data.rec) { this.G.bad(it.pos.clone(), -3, 'רק הקלטות לארכיון'); return false; }
    this.G.removeItem(it);
    this.G.good(new THREE.Vector3(this.archive!.x, 0, this.archive!.z), 18, 'נשמר שלם ✓');
    if (p) p.delivered++;
    return true;
  }
  sortTo(udp: boolean, it: Item, p: Player | null): boolean {
    const G = this.G;
    const a = it.data.app as { t: string; u: boolean } | undefined;
    if (!a) return false;
    const st = udp ? this.udpGate! : this.archive!;
    G.removeItem(it);
    if (a.u === udp) { G.good(new THREE.Vector3(st.x, 0, st.z), 16 + (this.onBeat() ? 4 : 0), udp ? '⚡ חי!' : '🛡 שלם!'); if (p) p.delivered++; }
    else G.bad(new THREE.Vector3(st.x, 0, st.z), -8, a.u ? `${a.t}: עדיף מהר (UDP)` : `${a.t}: חייב להגיע שלם (TCP)`);
    return true;
  }

  update(dt: number) {
    const G = this.G;
    const prev = this.beat;
    this.beat = (this.beat + dt * this.bpm / 60) % 1;
    if (this.beat < prev) {
      this.beatN++;
      if (!G.tutorial) {
        const every = this.level === 2 ? 3 : 2;
        const fast = G.scaleK() > 1.1 && this.beatN % 6 === 0;
        if (this.beatN % every === 0 || fast) this.spawn();
        if (this.level === 1 && this.beatN % 9 === 0) { this.spawn('rec'); }
      }
      for (const s of [...this.speakers, ...this.screens]) s.obj.scale.setScalar(1.08);
    } else for (const s of [...this.speakers, ...this.screens]) s.obj.scale.lerp(new THREE.Vector3(1, 1, 1), dt * 8);
    // belt movement
    const ridingNow = this.riding.filter((r) => !r.dead && r.on);
    for (const it of ridingNow) {
      const x = (it.data.x as number) + this.speed * (it.data.rec ? 0.6 : 1) * dt;
      it.data.x = x;
      it.pos.set(x, 0.5, it.data.z as number);
      if (x > BX1) {
        const belt = it.on!; belt.hold = belt.hold.filter((h) => h !== it); it.on = null;
        it.flying = true; it.vel.set(2, 2, 3);
        it.data.offEnd = true;
      }
    }
    this.riding = ridingNow.filter((r) => r.on);
    // freshness
    if (!G.tutorial) for (const it of G.items) {
      if (it.dead || it.data.life === undefined) continue;
      it.data.life = (it.data.life as number) - dt;
      if ((it.data.life as number) <= 0 && (it.data.kind === 'voice' || it.data.kind === 'video')) {
        G.bad(it.pos.clone(), -4, 'איחור! 🙉');
        this.mood = Math.max(-1, this.mood - 0.3);
        G.removeItem(it); sfx('lose');
      }
      if ((it.data.life as number) <= 0 && it.data.app) { G.bad(it.pos.clone(), -5, 'נתקע'); G.removeItem(it); }
    }
    this.mood *= 1 - dt * 0.1;
    const t = G.time;
    this.crowd.forEach((f, i) => {
      const jump = this.mood > 0 ? Math.abs(Math.sin(t * this.bpm / 60 * Math.PI + i)) * 0.25 * this.mood : 0;
      f.rig.parts.Body.position.y = f.rig.rest.Body.y + jump;
      const arm = this.mood > 0.2 ? 2.6 : this.mood < -0.2 ? 0.3 : 0.2;
      f.rig.parts.ArmL.rotation.x = arm + Math.sin(t * 6 + i) * 0.2; f.rig.parts.ArmR.rotation.x = arm + Math.cos(t * 6 + i) * 0.2;
    });
  }
  lost(it: Item) {
    const G = this.G;
    if (it.data.rec) { G.bad(it.pos.clone().setY(0), -12, 'הקלטה אבדה! TCP ישלח שוב'); setTimeout(() => { if (!G.ended) this.spawn('rec'); }, 1500); return; }
    if (it.data.app) { G.bad(it.pos.clone().setY(0), -4, 'נפל'); return; }
    if (it.data.kind) G.popAt(it.data.offEnd ? 'אבד, ממשיכים (UDP)' : 'אבד', it.pos.clone().setY(1), '#8d97a6');
    G.addScore(-1);
  }
  orders(): OrderView[] {
    const list = this.G.items.filter((i) => !i.dead && i.data.life !== undefined).sort((a, b) => (a.data.life as number) - (b.data.life as number)).slice(0, 7);
    return list.map((i) => ({ id: i.id, icon: i.data.kind === 'voice' ? '🎤' : i.data.kind === 'video' ? '🎥' : i.data.rec ? '📼' : '📱', text: i.data.app ? (i.data.app as { t: string }).t : i.data.kind === 'voice' ? 'לרמקול' : i.data.kind === 'video' ? 'למסך' : 'לארכיון', t: i.data.life as number, max: i.data.max as number, color: i.data.kind === 'voice' ? '#ff6b9a' : i.data.kind === 'video' ? '#4c9be8' : '#16b3a3' }));
  }
  status() { return this.level === 0 ? '🎤 לרמקול · 🎥 למסך · מהר! איחור גרוע מאובדן · בקצב = בונוס' : this.level === 1 ? 'וגם: 📼 הקלטות לארכיון. הן TCP: אסור לאבד אף אחת' : 'מיינו כל אפליקציה: UDP (חי, מהיר) או TCP (שלם, אמין)'; }

  botGoal(b: Player): Goal | null {
    const G = this.G;
    if (b.carry) {
      const k = b.carry.data.kind;
      if (k === 'voice') return { k: 'drop', st: nearest(this.speakers, b) };
      if (k === 'video') return { k: 'drop', st: nearest(this.screens, b) };
      if (k === 'rec' && this.archive) return { k: 'drop', st: this.archive };
      if (k === 'app') return { k: 'drop', st: (b.carry.data.app as { u: boolean }).u ? this.udpGate! : this.archive! };
      return { k: 'floor', x: b.pos.x, z: b.pos.z };
    }
    const its = G.items.filter((i) => !i.dead && !i.holder && !i.flying && i.data.kind && (!i.claim || i.claim === b));
    if (!its.length) return { k: 'goto', x: b.pos.x < 0 ? -2 : 2, z: 0 };
    its.sort((a, c) => (c.pos.x - a.pos.x) * 0.6 + (a.pos.distanceTo(b.pos) - c.pos.distanceTo(b.pos)) * 0.4);
    return { k: 'pick', it: its[0] };
  }

  async lesson(T: Tutor) {
    const G = this.G;
    let live = 0;
    G.on('live', () => live++);
    await T.say('יו! אני המלך אודפי. פה הכול קורה בשידור חי: שירה, וידאו, שיחות. ובשידור חי עובדים עם UDP!');
    await T.say('UDP לא עושה לחיצת יד, לא ממספר ולא מחכה לאישורים. הוא פשוט שולח, הכי מהר שאפשר.');
    const b1 = this.spawn('voice');
    await T.task('תפסו את בועת הקול 🎤 מהמסוע והכניסו אותה לרמקול 🔊.', () => live >= 1 || b1.dead, () => (b1.dead ? this.speakers[0].obj.position.clone() : b1.pos.clone()));
    await T.ask({ q: 'איזה פרוטוקול תעבורה מתאים לשיחת VoIP?', a: ['UDP', 'TCP', 'FTP', 'ARP'], c: 0, e: 'בשיחה חיה עדיף לאבד קצת מאשר לחכות לשליחה חוזרת.' });
    await T.say('VoIP זה קול על גבי רשת IP: שיחות טלפון דרך האינטרנט. בועה שנפלה? לא נורא, השיר ממשיך. אבל בועה שמאחרת כבר לא שימושית: הקהל שומע הד. כאן איחור גרוע מאובדן!');
    await T.ask({ q: 'UDP מוודא שכל מקטע הגיע ליעד.', a: ['לא נכון', 'נכון'], c: 0, e: 'לא נכון. UDP לא שולח אישורים ולא שולח שוב.' });
    await T.say('גם DNS ו-DHCP עובדים ב-UDP: הודעות קצרות שצריכות תשובה מהירה. ומה צריך TCP? כל דבר שחייב להגיע שלם: קבצים, מיילים, דפי אינטרנט.');
    await T.ask({ q: 'מה מתאים דווקא ל-TCP?', a: ['הורדת קובץ', 'שיחת וידאו חיה', 'משחק אונליין מהיר', 'שידור רדיו חי'], c: 0, e: 'קובץ חייב להגיע שלם, ביט אחרי ביט: TCP.' });
    await T.say('במשמרת: בועות עולות על המסוע בכל פעימה. תפסו, זרקו ליעד, ועשו את זה בקצב לבונוס. הקהל מחכה!');
  }
}
function nearest(list: Station[], b: Player) { return list.slice().sort((a, c) => Math.hypot(a.x - b.pos.x, a.z - b.pos.z) - Math.hypot(c.x - b.pos.x, c.z - b.pos.z))[0]; }

export const island4: IslandDef = {
  n: 4, name: 'אצטדיון השידור החי', topic: 'UDP ושידור חי (VoIP)', punch: 'משחק קצב',
  ruler: { model: 'ru_udpi', name: 'המלך אודפי', title: 'מלך הבמה', color: '#9b5cf0' },
  music: 'stage', sky: ['#b8b0f0', '#ffd6e8'], color: '#b9a6ff',
  levels: ['קול לרמקול, וידאו למסך, מהר ובקצב', 'גם הקלטות TCP שאסור לאבד', 'מיון אפליקציות: UDP או TCP'],
  perk: 'dash',
  card: { title: 'למה לא לחכות?', text: 'בשיחה חיה, מקטע ששולחים שוב יגיע מאוחר מדי. לכן VoIP, וידאו חי ומשחקים בוחרים UDP: עדיף לאבד מעט מאשר לחכות.' },
  quiz: [
    { q: 'איזה פרוטוקול מתאים לשיחת VoIP?', a: ['UDP', 'TCP', 'FTP', 'ARP'], c: 0 },
    { q: 'UDP מוודא שכל מקטע הגיע ליעד.', a: ['לא נכון', 'נכון'], c: 0 },
    { q: 'מה זה VoIP?', a: ['שיחות קול על גבי רשת IP', 'פרוטוקול לשליחת מייל', 'סוג של כבל', 'שרת שמות'], c: 0 },
    { q: 'מה מתאים ל-TCP?', a: ['הורדת קובץ', 'שיחת וידאו חיה', 'משחק אונליין', 'שידור חי'], c: 0 },
    { q: 'מה מתאים ל-UDP?', a: ['שאילתת DNS', 'הורדת קובץ', 'שליחת מייל', 'העלאת אתר ב-FTP'], c: 0 },
    { q: 'למה UDP מהיר יותר מ-TCP?', a: ['אין לו לחיצת יד, אישורים ושליחה חוזרת', 'הוא עובר בכבל אחר', 'הוא דוחס את המידע', 'הוא מדלג על הנתבים'], c: 0 },
    { q: 'בשידור חי מקטע אבד. מה UDP עושה?', a: ['כלום: ממשיכים הלאה', 'שולח אותו שוב', 'עוצר את השידור', 'שולח את כל השידור מההתחלה'], c: 0 },
    { q: 'TCP אמין אבל איטי, ו-UDP:', a: ['לא אמין אבל מהיר', 'אמין ומהיר', 'איטי ולא אמין', 'עובד רק באלחוט'], c: 0 },
    { q: 'גם TCP וגם UDP משתמשים ב:', a: ['מספרי פורט', 'לחיצת יד משולשת', 'אישורי ACK', 'שליחה חוזרת'], c: 0 },
  ],
  make: (G, level) => new Stage(G, level),
};
