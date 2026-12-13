/** Panels over the map: garage (hats), album (knowledge cards), settings (volume, quality, assist, keyboard test), credits. */
import { app, humans, profOf, setQuality } from '../app';
import { HATS, PLAYER_COLORS, PLAYER_SHAPES } from '../core/art';
import { save, saveData, resetAll } from '../core/save';
import { getVolume, setVolume, sfx } from '../core/audio';
import { KEYSETS, keysDown, KEYLABEL } from '../core/input';
import { ISLANDS, ISLAND_INFO } from '../islands';
import { PERK_NAME } from '../islands/types';
import { el, esc, bidi, onFrame } from './dom';

function panel(title: string): { wrap: HTMLElement; body: HTMLElement; close: () => void } {
  const wrap = el('div', 'panel-wrap');
  const p = el('div', 'panel cloud');
  p.innerHTML = `<button class="icon-btn close">✖</button><h2>${title}</h2>`;
  const body = el('div');
  p.append(body); wrap.append(p);
  document.getElementById('screen')!.append(wrap);
  const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && wrap.isConnected) { e.stopPropagation(); close(); } };
  const close = () => { window.removeEventListener('keydown', onKey, true); if (!wrap.isConnected) return; wrap.remove(); sfx('click'); };
  window.addEventListener('keydown', onKey, true);
  p.querySelector<HTMLButtonElement>('.close')!.onclick = close;
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
  return { wrap, body, close };
}

export function openGarage(onClose: () => void) {
  const crew = humans();
  if (!crew.length) return;
  let who = 0;
  const { body, wrap } = panel('🎩 המוסך');
  const draw = () => {
    const s = crew[who], p = profOf(s);
    const tabs = crew.map((c, i) => `<button class="${i === who ? 'on' : ''}" data-i="${i}" style="border-color:${PLAYER_COLORS[c.idx]}">${PLAYER_SHAPES[c.idx]} ${esc(c.name)}</button>`).join('');
    const tiles = Object.entries(HATS).map(([id, h]) => {
      const own = p.hats.includes(id), on = p.hat === id, ruler = h.price < 0;
      if (ruler && !own) return `<div class="tile locked"><div class="em">👑</div><b>${esc(h.name)}</b><small>זוכים בזהב אצל השליט</small></div>`;
      return `<div class="tile ${own ? 'own' : ''} ${on ? 'on' : ''}"><div class="em">${ruler ? '👑' : '🎩'}</div><b>${esc(h.name)}</b>${own ? `<button class="btn small ${on ? 'alt' : 'teal'}" data-wear="${id}">${on ? 'להוריד' : 'לחבוש'}</button>` : `<button class="btn small" data-buy="${id}" ${p.coins < h.price ? 'disabled' : ''}><i class="cn"></i> ${h.price}</button>`}</div>`;
    }).join('');
    body.innerHTML = `<div class="tabs">${tabs}</div><p>מטבעות: <b><i class="cn"></i> ${p.coins}</b> · יתרונות: ${p.perks.length ? p.perks.map((k) => esc(PERK_NAME[k] ?? k)).join(', ') : 'עדיין אין (מקבלים בכסף אצל השליטים)'}</p><div class="grid">${tiles}</div>
    <h3 style="margin-top:16px">צבע הרחפת של הצוות</h3><div class="tabs">${['#ff8a7a', '#4cc3b5', '#ffc94a', '#b9a6ff', '#7fcf8a', '#ff9ad5'].map((c) => `<button data-craft="${c}" class="${saveData().craft === c ? 'on' : ''}" style="background:${c};width:44px;height:34px"></button>`).join('')}</div>`;
    body.querySelectorAll<HTMLButtonElement>('[data-i]').forEach((b) => b.onclick = () => { who = +b.dataset.i!; draw(); });
    body.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) => b.onclick = () => { const id = b.dataset.buy!; const h = HATS[id]; if (p.coins >= h.price) { p.coins -= h.price; p.hats.push(id); p.hat = id; s.hat = id; save(); sfx('coin'); draw(); } });
    body.querySelectorAll<HTMLButtonElement>('[data-wear]').forEach((b) => b.onclick = () => { const id = b.dataset.wear!; p.hat = p.hat === id ? null : id; s.hat = p.hat; save(); sfx('click'); draw(); });
    body.querySelectorAll<HTMLButtonElement>('[data-craft]').forEach((b) => b.onclick = () => { saveData().craft = b.dataset.craft!; save(); sfx('click'); draw(); });
  };
  draw();
  const obs = new MutationObserver(() => { if (!wrap.isConnected) { obs.disconnect(); onClose(); } });
  obs.observe(document.getElementById('screen')!, { childList: true });
}

export function openAlbum() {
  const crew = humans().map(profOf);
  const { body } = panel('📒 אלבום הקלפים של עננה');
  const tiles = ISLAND_INFO.map((info) => {
    const d = ISLANDS[info.n];
    const has = crew.some((p) => p.cards[info.n]);
    if (!d) return `<div class="tile card-tile locked"><h4>${info.n}. ${esc(info.name)}</h4><p>בקרוב</p></div>`;
    return has ? `<div class="tile card-tile own"><h4>${info.n}. ${bidi(esc(d.card.title))}</h4><p>${bidi(esc(d.card.text))}</p></div>`
      : `<div class="tile card-tile locked"><h4>${info.n}. ???</h4><p>קלף נסתר מופיע פעם אחת בכל משמרת באי ${esc(info.name)}. מי שתופס אותו, זוכה.</p></div>`;
  }).join('');
  body.innerHTML = `<p>נאספו ${ISLAND_INFO.filter((i) => crew.some((p) => p.cards[i.n])).length} מתוך 11.</p><div class="grid">${tiles}</div>`;
}

export function openSettings() {
  const { body } = panel('⚙️ הגדרות');
  const v = getVolume();
  const q = app.quality;
  body.innerHTML = `
  <div class="range"><span>🎵 מוזיקה</span><input type="range" min="0" max="1" step="0.05" value="${v.music}" data-v="music"></div>
  <div class="range"><span>🔊 אפקטים</span><input type="range" min="0" max="1" step="0.05" value="${v.sfx}" data-v="sfx"></div>
  <div class="tabs">איכות גרפיקה: ${['נמוכה (מחשב חלש)', 'רגילה', 'גבוהה'].map((n, i) => `<button data-q="${i}" class="${q === i ? 'on' : ''}">${n}</button>`).join('')}</div>
  <label style="font-weight:600"><input type="checkbox" class="assist" ${saveData().assist ? 'checked' : ''}> מצב סיוע: זמנים ארוכים יותר (לכיתה או לשחקנים חדשים)</label>
  <h3 style="margin-top:14px">בדיקת מקלדת</h3>
  <p>כל השחקנים לוחצים יחד על המקשים שלהם. מקש שלא נדלק נבלע במקלדת (מגבלה של מקלדות זולות): נסו סט אחר, מקלדת נוספת או בקר.</p>
  <div class="kbtest"></div>
  <p style="margin-top:14px"><button class="btn small coral reset">מחיקת כל השמירות במחשב הזה</button></p>`;
  body.querySelectorAll<HTMLInputElement>('[data-v]').forEach((i) => i.oninput = () => setVolume(i.dataset.v as 'music' | 'sfx', +i.value));
  body.querySelectorAll<HTMLButtonElement>('[data-q]').forEach((b) => b.onclick = () => { setQuality(+b.dataset.q!); body.querySelectorAll('[data-q]').forEach((x) => x.classList.toggle('on', x === b)); });
  body.querySelector<HTMLInputElement>('.assist')!.onchange = (e) => { saveData().assist = (e.target as HTMLInputElement).checked; save(); };
  body.querySelector<HTMLButtonElement>('.reset')!.onclick = () => { if (confirm('למחוק את כל הפרופילים, המפתחות והמטבעות במחשב הזה?')) { resetAll(); location.reload(); } };
  const kb = body.querySelector<HTMLElement>('.kbtest')!;
  const name = (c: string) => c.replace('Key', '').replace('Numpad', 'N').replace('Arrow', '').replace('Period', '.').replace('Comma', ',').replace('Slash', '/').replace('Up', '↑').replace('Down', '↓').replace('Left', '←').replace('Right', '→').replace('Add', '+').replace('Enter', '⏎');
  const off = onFrame(() => {
    if (!kb.isConnected) { off(); return; }
    const dn = new Set(keysDown());
    kb.innerHTML = (Object.keys(KEYSETS) as (keyof typeof KEYSETS)[]).map((id) => {
      const k = KEYSETS[id];
      const all = [...k.up, ...k.left, ...k.down, ...k.right, ...k.grab, ...k.work, ...k.dash];
      return `<div class="set"><b>${esc(KEYLABEL[id])}</b><div class="keys">${all.map((c) => `<kbd class="${dn.has(c) ? 'dn' : ''}">${name(c)}</kbd>`).join('')}</div></div>`;
    }).join('') + `<div class="set"><b>לחוצים עכשיו: ${dn.size}</b></div>`;
  });
}

export function openCredits() {
  const { body } = panel('ℹ️ עיר השירותים');
  body.innerHTML = `<p style="font-size:18px;line-height:1.6">משחק צוות למקצוע מערכות תקשוב, כיתה י"א: שכבת התעבורה ושכבת היישום (פורטים, TCP, UDP, DNS, HTTP, FTP, דואר, VoIP ו-DHCP).<br>
  מבוסס על הספר "שער לרשת" ועל תכנית הלימודים. במקומות שבהם הספר טועה, המשחק מלמד את העובדה הנכונה.<br><br>
  נבנה ב-Three.js, TypeScript ו-Vite. הדמויות והמבנים עוצבו ב-Blender. מוזיקה ואפקטים נוצרים בקוד.<br>
  גופנים: Rubik ו-Secular One (רישיון OFL).<br><br>
  שליטה: עד 4 שחקנים על מחשב אחד: שני סטים במקלדת (WASD וחיצים), סט שלישי (IJKL), מקשי המספרים, עכבר, ובקרים. מקלדת נוספת עובדת כהרחבה של אותה מקלדת: לכל שחקן סט מקשים משלו.</p>`;
}
