/** Running an island: the ruler's lesson (first time), the shift, results and prizes, then the ruler's challenge. */
import { app, setActive, humans, profOf } from './app';
import { Shift, type ShiftResult } from './game/shift';
import { Tutor, shuffle, type Q } from './game/tutor';
import { ISLANDS } from './islands';
import { PERK_NAME } from './islands/types';
import { HATS, PLAYER_COLORS, PLAYER_SHAPES } from './core/art';
import { save, saveData } from './core/save';
import { sfx, playMusic, musicRush, stopMusic } from './core/audio';
import { el, esc, wait, onFrame } from './ui/dom';
import { readPad, pressedCode, type DeviceId } from './core/input';
import { LEVEL_NAMES } from './ui/map';

const PERKS: ('speed' | 'throw' | 'dash' | 'work')[] = ['speed', 'throw', 'dash', 'work'];

function newShift(n: number) {
  const def = ISLANDS[n];
  return new Shift(app.renderer, app.seats, { sky: def.sky, quality: app.quality, assist: saveData().assist, cardWanted: humans().some((s) => !profOf(s).cards[n]), auto: app.test.has('auto') });
}

export async function runIsland(n: number, level: number, mode: 'play' | 'lesson' | 'quiz', back: () => void) {
  const def = ISLANDS[n];
  const crew = humans();
  const allKeyed = () => crew.every((s) => profOf(s).keys[n]);
  if (mode === 'quiz') { await challengeScene(n); back(); return; }
  const needLesson = mode === 'lesson' || (level === 0 && crew.some((s) => !profOf(s).lessons[n]));
  if (needLesson) {
    const ok = await lessonPhase(n);
    if (!ok) { back(); return; }
    if (mode === 'lesson') { back(); return; }
  }
  const wasKeyed = allKeyed();
  // the shift (repeatable)
  for (;;) {
    const G = newShift(n);
    const L = def.make(G, level);
    const T = new Tutor(G, def.ruler);
    G.spawnPlayers(L.spawns);
    const prom = G.start(L, false);
    T.place(...L.rulerAt);
    G.running = false;
    setActive({ update: (dt) => G.update(dt), dispose: () => { T.dispose(); G.dispose(); } });
    playMusic(def.music);
    const helpEl = controlsHelp();
    const quitP = pauseButton(G);
    await countdown(G, `${def.name} · ${LEVEL_NAMES[level]}`);
    G.running = true;
    const rushOff = onFrame(() => musicRush(G.left < 30 && !G.ended));
    app.phase = 'shift'; app.shift = G;
    const res = await Promise.race([prom, quitP]);
    app.log.push(`island ${n} level ${level}: score ${res.score} stars ${res.stars} delivered ${res.delivered} card ${res.card} strength ${G.strength} th ${G.thresholdsScaled().join('/')}`);
    app.phase = 'results';
    rushOff(); musicRush(false); helpEl.remove();
    if (!wasKeyed && !res.quit) app.freeTime = 0; else app.freeTime += G.time;
    if (res.quit) { back(); return; }
    stopMusic();
    const prizes = award(n, level, res, G.time);
    const choice = await results(G, n, level, res, prizes);
    if (choice === 'again') { continue; }
    if (choice === 'quiz') { await challenge(n, G, T); }
    back();
    return;
  }
}

async function lessonPhase(n: number): Promise<boolean> {
  const def = ISLANDS[n];
  const G = newShift(n);
  G.opts.cardWanted = false;
  const L = def.make(G, 0);
  const T = new Tutor(G, def.ruler);
  G.spawnPlayers(L.spawns);
  void G.start(L, true);
  T.place(...L.rulerAt);
  setActive({ update: (dt) => G.update(dt), dispose: () => { T.dispose(); G.dispose(); } });
  playMusic('lesson');
  const helpEl = controlsHelp();
  const t0 = performance.now();
  app.phase = 'lesson'; app.shift = G;
  let quit = false;
  const seenBefore = humans().every((s) => profOf(s).lessons[n]);
  const quitP = pauseButton(G, seenBefore).then((r) => { T.skipAll = true; if (r.quit) quit = true; });
  if (app.test.has('skiplesson')) T.skipAll = true;
  await Promise.race([L.lesson(T), quitP]);
  helpEl.remove();
  if (quit) return false;
  const secs = (performance.now() - t0) / 1000;
  for (const s of humans()) {
    const p = profOf(s);
    p.lessons[n] = true; p.lessonSec += secs;
    const right = T.checks.right.get(s.idx) ?? 0;
    p.checks[n] = right * 100 + T.checks.asked;
  }
  save();
  app.freeTime = 0;
  G.end(true);
  return true;
}

function award(n: number, level: number, r: ShiftResult, secs = 0) {
  const out: string[] = [];
  const def = ISLANDS[n];
  for (const s of humans()) {
    const p = profOf(s);
    p.playSec += Math.round(secs);
    if (r.card && !p.cards[n]) { p.cards[n] = true; }
    if (r.score > p.best[n][level]) p.best[n][level] = r.score;
    if (r.stars > p.stars[n][level]) p.stars[n][level] = r.stars;
    if (r.stars >= 1 && p.medals[n] < level + 1) {
      p.medals[n] = level + 1;
      if (level === 0) { p.coins += 30; out.push(`${s.name}: מדליית ארד 🥉 ו-30 מטבעות`); }
      if (level === 1) { p.coins += 50; const perk = def.perk ?? PERKS[n % 4]; if (!p.perks.includes(perk)) p.perks.push(perk); s.perks = p.perks; out.push(`${s.name}: מדליית כסף 🥈, ${PERK_NAME[perk]} ו-50 מטבעות`); }
      if (level === 2) { p.coins += 80; const hat = 'r' + n; if (!p.hats.includes(hat)) p.hats.push(hat); out.push(`${s.name}: מדליית זהב 🥇, ${HATS[hat]?.name ?? 'כתר'} ו-80 מטבעות`); }
    } else if (r.stars >= 1) { p.coins += 5 + r.stars * 3; }
  }
  save();
  return out;
}

function results(G: Shift, n: number, level: number, r: ShiftResult, prizes: string[]): Promise<'again' | 'map' | 'quiz'> {
  const def = ISLANDS[n];
  const needQuiz = humans().some((s) => profOf(s).medals[n] > 0 && !profOf(s).keys[n]);
  sfx(r.stars ? 'win' : 'lose');
  const th = G.thresholdsScaled();
  const wrap = el('div', 'panel-wrap');
  const per = G.players.filter((p) => p.delivered > 0).map((p) => `<tr><td style="color:${p.color}">${p.shape} ${esc(p.seat.name)}</td><td>${p.delivered} משלוחים</td></tr>`).join('');
  wrap.innerHTML = `<div class="panel cloud results"><h2>סוף משמרת · ${esc(def.name)} · ${LEVEL_NAMES[level]}</h2>
    <div class="big">${r.score}</div>
    <div class="stars">${[1, 2, 3].map((i) => `<i class="${r.stars >= i ? 'on' : ''}">★</i>`).join('')}</div>
    <div style="text-align:center">כוכב: ${th[0]} · שניים: ${th[1]} · שלושה: ${th[2]}</div>
    ${per ? `<table>${per}</table>` : ''}
    ${r.card ? '<div class="prize">📒 קלף ידע חדש נכנס לאלבום!</div>' : ''}
    ${prizes.map((p) => `<div class="prize">🎁 ${esc(p)}</div>`).join('')}
    ${r.stars === 0 ? '<div class="prize">צריך לפחות כוכב אחד כדי לעבור. עוד ניסיון?</div>' : ''}
    ${needQuiz ? `<div class="prize">👑 ${esc(def.ruler.name)} מחכה לכם עם האתגר. מי שמגיע ל-70% מקבל את המפתח לאי הבא.</div>` : ''}
    <div class="btns">${needQuiz ? '<button class="btn coral" data-c="quiz">👑 לאתגר השליט</button>' : ''}<button class="btn teal" data-c="again">↻ שוב</button><button class="btn alt" data-c="map">🗺️ למפה</button></div></div>`;
  document.getElementById('screen')!.append(wrap);
  if (r.stars) sfx('star');
  return new Promise((res) => {
    const done = (c: 'again' | 'map' | 'quiz') => { off(); wrap.remove(); res(c); };
    wrap.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) => b.onclick = () => done(b.dataset.c as 'again'));
    let t = 0;
    const off = onFrame((dt) => {
      t += dt;
      if (t < 1) return;
      for (const s of humans()) { if (s.dev === 'mouse') continue; const p = readPad(s.dev as DeviceId); if (p.grabDown) done(needQuiz ? 'quiz' : 'map'); if (p.dashDown) done('again'); }
      if (pressedCode('Space')) done(needQuiz ? 'quiz' : 'map');
      if (app.test.has('auto') && t > 2.5) done(needQuiz ? 'quiz' : 'map');
    });
  });
}

/** Ruler's challenge on the current scene: 7 questions, each human needs 5 (70%) for the key; one retry round. */
async function challenge(n: number, G: Shift, T: Tutor) {
  const def = ISLANDS[n];
  const crew = humans().filter((s) => !profOf(s).keys[n]);
  if (!crew.length) return;
  playMusic('lesson');
  app.phase = 'quiz';
  const pool = shuffle(def.quiz);
  let used = 0;
  let pending = crew;
  for (let round = 0; round < 2 && pending.length; round++) {
    await T.say(round === 0 ? `אתגר השליט! ${pool.length >= 7 ? 7 : pool.length} שאלות. כל אחד עונה בעצמו, ומי שעונה נכון על 5 לפחות (70%) מקבל את המפתח.` : 'עוד סבב, עם שאלות חדשות, למי שעוד לא קיבל מפתח. בהצלחה!');
    const right = new Map<number, number>();
    const qs: Q[] = [];
    for (let i = 0; i < 7; i++) { qs.push(pool[used % pool.length]); used++; }
    const others = app.seats;
    // only the pending players answer: temporarily hide the rest from the tutor
    const saved = G.seats;
    G.seats = others.filter((s) => s.dev === 'bot' || pending.includes(s));
    for (let i = 0; i < qs.length; i++) {
      const r = await T.ask(qs[i], { title: `אתגר השליט ${i + 1}/7`, count: false });
      for (const [idx, ok] of r) if (ok) right.set(idx, (right.get(idx) ?? 0) + 1);
    }
    G.seats = saved;
    const lines: string[] = [];
    const still: typeof pending = [];
    for (const s of pending) {
      const p = profOf(s);
      const k = right.get(s.idx) ?? 0;
      const pct = Math.round(k / 7 * 100);
      p.quiz[n] = Math.max(p.quiz[n], pct);
      if (k >= 5) { p.keys[n] = true; lines.push(`${PLAYER_SHAPES[s.idx]} ${s.name}: ${k}/7 · 🔑 קיבל/ה את המפתח!`); }
      else { lines.push(`${PLAYER_SHAPES[s.idx]} ${s.name}: ${k}/7 · עוד לא`); still.push(s); }
    }
    save();
    sfx(still.length ? 'bad' : 'win');
    await T.say(lines.join(' · '));
    pending = still;
  }
  app.log.push(`quiz ${n}: keys ${humans().map((s) => profOf(s).keys[n]).join(',')}`);
  if (pending.length) await T.say('אפשר לנסות שוב את האתגר מהמפה, בכפתור "אתגר השליט". כדאי לעבור שוב על השיעור.');
  else await T.say(n < 11 ? 'המפתח שלכם! הגשר לאי הבא נפתח. נתראה בשמיים!' : 'סיימתם את כל עננה! העיר חזרה לעבוד בזכותכם.');
  if (n === 11 && !pending.length) await ending();
  app.freeTime = 0;
  void PLAYER_COLORS;
}

async function challengeScene(n: number) {
  const def = ISLANDS[n];
  const G = newShift(n);
  const L = def.make(G, 0);
  const T = new Tutor(G, def.ruler);
  G.spawnPlayers(L.spawns);
  void G.start(L, true);
  T.place(...L.rulerAt);
  setActive({ update: (dt) => G.update(dt), dispose: () => { T.dispose(); G.dispose(); } });
  await wait(300);
  G.paused = true;
  await challenge(n, G, T);
}

function countdown(G: Shift, title: string): Promise<void> {
  return new Promise((res) => {
    const e = el('div', 'toast', esc(title));
    document.getElementById('overlay')!.append(e);
    let i = 3;
    const step = () => {
      if (i === 0) { e.textContent = 'משמרת!'; sfx('bell'); setTimeout(() => { e.remove(); res(); }, 600); return; }
      e.textContent = `${title} · ${i}`; sfx('beat', 1 + (3 - i) * 0.2); i--; setTimeout(step, 750);
    };
    G.render();
    setTimeout(step, 500);
  });
}

function controlsHelp(): HTMLElement {
  const e = el('div', 'ctrl-help');
  e.innerHTML = humans().map((s) => `<div><b style="color:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]} ${esc(s.name)}</b> ${s.dev === 'mouse' ? 'שמאלי: הליכה · ימני: תפוס/זרוק · החזקת ימני: עבודה' : s.dev.startsWith('gp') ? 'A תפוס · X עבודה · B דאש' : { kbA: 'E תפוס (החזקה = זריקה) · R עבודה · Q דאש', kbB: '. תפוס · , עבודה · / דאש', kbC: 'O תפוס · P עבודה · U דאש', kbD: '9 תפוס · + עבודה · 7 דאש' }[s.dev as string] ?? ''}</div>`).join('');
  document.getElementById('overlay')!.append(e);
  return e;
}

/** Pause button and Esc: resume / quit. Resolves only on quit. */
function pauseButton(G: Shift, lesson = false): Promise<ShiftResult> {
  return new Promise((res) => {
    const b = el('button', 'icon-btn pause-btn', '⏸');
    document.getElementById('overlay')!.append(b);
    let menu: HTMLElement | null = null;
    const open = () => {
      if (menu || G.ended) return;
      G.paused = true;
      menu = el('div', 'panel-wrap');
      menu.innerHTML = `<div class="panel cloud" style="text-align:center"><h2>הפסקה</h2><div class="results"><div class="btns"><button class="btn teal" data-c="go">▶ ממשיכים</button>${lesson ? '<button class="btn alt" data-c="skip">⏭ דילוג על השיעור</button>' : ''}<button class="btn coral" data-c="quit">🗺️ יציאה למפה</button></div></div></div>`;
      document.getElementById('screen')!.append(menu);
      menu.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((x) => x.onclick = () => {
        const c = x.dataset.c;
        menu!.remove(); menu = null; G.paused = false;
        if (c === 'quit') { cleanup(); G.end(true); res({ score: 0, stars: 0, quit: true, card: false, delivered: 0 }); }
        if (c === 'skip') { cleanup(); res({ score: 0, stars: 0, quit: false, card: false, delivered: 0 }); }
      });
    };
    b.onclick = open;
    const off = onFrame(() => {
      if (G.ended && !menu) { cleanup(); return; }
      if (pressedCode('Escape')) { if (menu) { menu.remove(); menu = null; G.paused = false; } else open(); }
      for (const s of humans()) if (s.dev.startsWith('gp') && readPad(s.dev as DeviceId).pause) open();
    });
    const cleanup = () => { off(); b.remove(); };
  });
}

/** The ending: shown when the crew wins the last key. */
async function ending() {
  playMusic('final'); sfx('win');
  const rows = humans().map((s) => {
    const p = profOf(s);
    const keys = p.keys.filter(Boolean).length;
    const stars = p.stars.reduce((a, r) => a + (r ?? []).reduce((x: number, y: number) => x + (y ?? 0), 0), 0);
    return `<div class="end-row"><b style="color:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]} ${esc(s.name)}</b><span>🔑 ${keys}/11</span><span>⭐ ${stars}</span><span>⏱ ${Math.round(p.playSec / 60)} דק'</span></div>`;
  }).join('');
  const conf = Array.from({ length: 40 }, (_, i) => `<i style="left:${(i * 97) % 100}%;animation-delay:${(i % 10) * 0.35}s;background:${PLAYER_COLORS[i % 4]}"></i>`).join('');
  const w = el('div', 'panel-wrap ending');
  w.innerHTML = `<div class="confetti">${conf}</div><div class="panel cloud" style="text-align:center;max-width:640px">
    <h1>עננה מחוברת! 🎉</h1>
    <p>הרכבל מחלק כתובות, הספרייה עונה על שמות, הגשר לוחץ ידיים, הדואר זורם והדפים ננעלים. רעשן? הוא נשאר בעיר, אבל עכשיו כולם יודעים לזהות אותו.</p>
    <p>כל פעם שתפתחו אתר, תזכרו: DHCP, DNS, TCP, HTTPS ופורט. בדיוק כמו במרכזייה.</p>
    <div class="end-rows">${rows}</div>
    <p class="muted">אפשר לחזור לכל אי ולנסות להשיג 3 כוכבים בכל הרמות, ולאסוף את כובעי השליטים.</p>
    <div class="btns"><button class="btn teal">🗺️ חזרה לעננה</button></div></div>`;
  document.getElementById('screen')!.append(w);
  await new Promise<void>((res) => {
    const b = w.querySelector('button')!;
    b.onclick = () => res();
    if (app.test.has('auto')) setTimeout(res, 4000);
  });
  w.remove();
}
