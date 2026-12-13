/** The world map of Ananna: 11 floating islands, the team's hovercraft, and the island card. */
import * as THREE from 'three';
import { app, setActive, humans, profOf, islandOpen, maxLevel, crewProfiles, nextUnkeyed, type Scene3D } from '../app';
import { cloudPuff, deco, label, station, mesh, geo, PLAYER_COLORS, PLAYER_SHAPES, figure } from '../core/art';
import { kit } from '../core/models';
import { readPad, mouse, pressedCode, type DeviceId } from '../core/input';
import { sfx, playMusic } from '../core/audio';
import { saveData } from '../core/save';
import { ISLAND_INFO, ISLANDS } from '../islands';
import { el, esc, bidi } from './dom';
import { fmtTime } from '../game/shift';
import { showLobby } from './lobby';
import { openGarage, openAlbum, openSettings, openCredits } from './panels';

const MEDAL = ['—', '🥉', '🥈', '🥇'];
export const LEVEL_NAMES = ['ארד', 'כסף', 'זהב'];
const PRIZE = ['מפתח + 30 מטבעות', 'כרטיס יתרון + 50 מטבעות', 'הכתר של השליט + 80 מטבעות'];

export function islandPos(n: number) { return new THREE.Vector3((n - 6) * 8.5, 0, Math.sin(n * 1.1) * 6 - (n === 11 ? 4 : 0)); }

let selected = 1;
export function showMap(start: (n: number, level: number, mode: 'play' | 'lesson' | 'quiz') => void, opts: { forceNext?: boolean } = {}) {
  const scene = new THREE.Scene();
  scene.background = skyTex();
  scene.fog = new THREE.Fog('#ffe4cf', 30, 110);
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8a7d9', 1.6));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.0); sun.position.set(-10, 20, 12); scene.add(sun);
  for (let i = 0; i < 40; i++) { const c = cloudPuff(1.5 + Math.random() * 3); c.position.set((Math.random() - 0.5) * 140, -5 - Math.random() * 8, (Math.random() - 0.5) * 60); scene.add(c); }
  const isl: { n: number; root: THREE.Group; lock: THREE.Sprite | null }[] = [];
  for (const info of ISLAND_INFO) {
    const root = new THREE.Group();
    root.position.copy(islandPos(info.n));
    const open = islandOpen(info.n);
    const base = kit(info.n === 11 ? 'env_island_l' : 'env_island_m', undefined, 0.03) ?? roundIsland(info.n === 11 ? 4.2 : 3.2, info.color);
    if (base.userData.kit === undefined) base.scale.setScalar(info.n === 11 ? 0.42 : 0.42);
    root.add(base);
    const lm = station(info.theme, info.color, 1.8, 1.4, 1.2);
    lm.position.y = 0.02; root.add(lm);
    const tag = label(`${info.n} · ${info.name}`, { bg: open ? info.color : '#bdb6c9', fg: '#ffffff', w: 512, h: 96, scale: 0.75 });
    tag.position.y = 3.3; root.add(tag);
    let lock: THREE.Sprite | null = null;
    if (!open) { lock = label('🔒', { bg: '#ffffff', w: 128, h: 128, scale: 0.9 }); lock.position.y = 2.2; root.add(lock); }
    if (open && ISLANDS[info.n]) {
      const r = figure(ISLANDS[info.n].ruler.model, ISLANDS[info.n].ruler.color, '#fff4e0');
      r.root.position.set(1.3, 0, 0.8); r.root.rotation.y = -0.4; r.root.scale.setScalar(0.85); root.add(r.root);
    }
    scene.add(root);
    isl.push({ n: info.n, root, lock });
  }
  // path dots between islands
  for (let n = 1; n < 11; n++) {
    const a = islandPos(n), b = islandPos(n + 1);
    for (let k = 1; k < 8; k++) {
      const p = a.clone().lerp(b, k / 8);
      const dot = mesh(geo.sph(0.16), islandOpen(n + 1) ? '#fff4e0' : '#cfc6d6', 0);
      dot.position.set(p.x, -0.2 + Math.sin(k / 8 * Math.PI) * 0.6, p.z);
      scene.add(dot);
    }
  }
  const craft = deco('env_hovercraft', saveData().craft);
  scene.add(craft);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 400);
  if (!islandOpen(selected)) selected = 1;
  if (opts.forceNext) selected = nextUnkeyed();
  const craftPos = islandPos(selected).clone().add(new THREE.Vector3(-1.2, 1.2, 2.4));
  craft.position.copy(craftPos);
  const camPos = new THREE.Vector3();
  let level = Math.min(maxLevel(selected), 2);

  // ---------------------------------------------------------------- DOM
  const ui = el('div', 'map-ui');
  ui.innerHTML = `<div class="map-top"><div class="crew-chips"></div><div class="free-clock"></div></div>
  <div class="map-side"><button class="icon-btn" data-a="garage" title="מוסך">🎩</button><button class="icon-btn" data-a="album" title="אלבום">📒</button><button class="icon-btn" data-a="settings" title="הגדרות">⚙️</button><button class="icon-btn" data-a="crew" title="צוות">👥</button><button class="icon-btn" data-a="credits" title="קרדיטים">ℹ️</button></div>
  <div class="map-hint">חיצים / ימין-שמאל: אי · למעלה-למטה: רמה · תפוס: יוצאים · או לחיצה עם העכבר</div>
  <div class="island-card cloud"></div>`;
  document.getElementById('screen')!.append(ui);
  const card = ui.querySelector<HTMLElement>('.island-card')!;
  const chips = ui.querySelector<HTMLElement>('.crew-chips')!;
  const clock = ui.querySelector<HTMLElement>('.free-clock')!;
  chips.innerHTML = app.seats.map((s) => {
    const p = s.dev === 'bot' ? null : profOf(s);
    return `<span class="pchip" style="--c:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]} ${esc(s.name)}${p ? ` · 🔑${p.keys.filter(Boolean).length} · <span class="coin"><i class="cn"></i>${p.coins}</span>` : ' 🤖'}</span>`;
  }).join('');
  ui.querySelectorAll<HTMLButtonElement>('.map-side button').forEach((b) => b.onclick = () => {
    sfx('click');
    const a = b.dataset.a;
    if (a === 'garage') openGarage(() => { close(); showMap(start); });
    if (a === 'album') openAlbum();
    if (a === 'settings') openSettings();
    if (a === 'credits') openCredits();
    if (a === 'crew') { close(); showLobby(() => showMap(start)); }
  });

  const drawCard = () => {
    const info = ISLAND_INFO[selected - 1];
    const def = ISLANDS[selected];
    const open = islandOpen(selected);
    const ml = maxLevel(selected);
    level = Math.min(level, ml);
    const crew = humans();
    let html = `<h3 style="color:${info.color}">${selected}. ${esc(info.name)}</h3><div class="sub">${bidi(esc(info.topic))}${def ? ` · ${esc(def.punch)} · השליט: ${esc(def.ruler.name)}` : ''}</div>`;
    if (!def) html += `<div class="lock-note">🚧 האי הזה עדיין בבנייה.</div>`;
    else if (!open) html += `<div class="lock-note">🔒 כדי לטוס לכאן צריך את המפתח של אי ${selected - 1} (${esc(ISLAND_INFO[selected - 2].name)}).</div>`;
    else {
      const needLesson = crew.some((s) => !profOf(s).lessons[selected]);
      html += '<div class="row">' + [0, 1, 2].map((lv) => {
        const meds = crew.map((s) => `<span style="color:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]}</span>${profOf(s).stars[selected][lv] ? '★'.repeat(profOf(s).stars[selected][lv]) : '·'}`).join(' ');
        const dis = lv > ml;
        return `<button class="lvl m${lv + 1} ${lv === level ? 'sel' : ''}" data-lv="${lv}" ${dis ? 'disabled' : ''}><b>${MEDAL[lv + 1]} ${LEVEL_NAMES[lv]}</b><small>${esc(def.levels[lv])}</small><small>פרס: ${PRIZE[lv]}</small><span class="meds">${dis ? '🔒 קודם ' + LEVEL_NAMES[lv - 1] : meds}</span></button>`;
      }).join('') + '</div>';
      const keys = crew.map((s) => `<span class="pchip" style="--c:${PLAYER_COLORS[s.idx]}">${PLAYER_SHAPES[s.idx]} ${esc(s.name)}: ${profOf(s).keys[selected] ? '🔑 יש מפתח' : profOf(s).quiz[selected] >= 0 ? `אתגר: ${profOf(s).quiz[selected]}%` : 'אין מפתח'}</span>`).join('');
      const canQuiz = crew.some((s) => profOf(s).medals[selected] > 0 && !profOf(s).keys[selected]);
      html += `<div class="keys-row">${keys}</div><div class="row" style="margin-top:10px">
        <button class="btn teal go">${needLesson && level === 0 ? '▶ שיעור עם השליט ומשמרת' : '▶ למשמרת'}</button>
        ${!needLesson ? '<button class="btn small alt lesson">📖 השיעור שוב</button>' : ''}
        ${canQuiz ? '<button class="btn small coral quiz">👑 אתגר השליט</button>' : ''}</div>`;
    }
    card.innerHTML = html;
    card.querySelectorAll<HTMLButtonElement>('.lvl').forEach((b) => b.onclick = () => { level = +b.dataset.lv!; sfx('click'); drawCard(); });
    card.querySelector<HTMLButtonElement>('.go')?.addEventListener('click', () => go('play'));
    card.querySelector<HTMLButtonElement>('.lesson')?.addEventListener('click', () => go('lesson'));
    card.querySelector<HTMLButtonElement>('.quiz')?.addEventListener('click', () => go('quiz'));
  };
  const go = (mode: 'play' | 'lesson' | 'quiz') => {
    if (!ISLANDS[selected] || !islandOpen(selected)) { sfx('bad'); return; }
    sfx('open'); close(); start(selected, level, mode);
  };
  const choose = (n: number) => { if (n < 1 || n > 11) return; selected = n; level = Math.min(maxLevel(n), 2); sfx('whoosh'); drawCard(); };
  drawCard();
  playMusic('map');

  const raycaster = new THREE.Raycaster();
  let t = 0, forced = false;
  const sceneObj: Scene3D = {
    update(dt) {
      t += dt;
      // free time clock
      app.freeTime += dt;
      const left = app.FREE_LIMIT - app.freeTime;
      clock.textContent = left > 0 ? `⏳ זמן חופשי ${fmtTime(left)}` : '⏳ חלון תחזוקה';
      if (left <= 0 && !forced && crewProfiles().length) { forced = true; maintenance(); }
      for (const s of humans()) {
        if (s.dev === 'mouse') continue;
        const p = readPad(s.dev as DeviceId);
        if (p.nav === 'right') choose(Math.min(11, selected + 1));
        if (p.nav === 'left') choose(Math.max(1, selected - 1));
        if (p.nav === 'up') { level = Math.min(maxLevel(selected), level + 1); drawCard(); }
        if (p.nav === 'down') { level = Math.max(0, level - 1); drawCard(); }
        if (p.grabDown) go('play');
      }
      if (pressedCode('Space')) go('play');
      if (mouse.lDown && mouse.inside) {
        raycaster.setFromCamera(new THREE.Vector2(mouse.x, mouse.y), camera);
        for (const i of isl) if (raycaster.intersectObject(i.root, true).length) { choose(i.n); break; }
      }
      // hovercraft and camera
      const target = islandPos(selected).clone().add(new THREE.Vector3(-1.8, 1.2 + Math.sin(t * 1.6) * 0.15, 2.6));
      craftPos.lerp(target, Math.min(1, dt * 2.2));
      const dir = target.clone().sub(craft.position);
      craft.position.copy(craftPos);
      if (dir.length() > 0.05) craft.rotation.y = Math.atan2(-dir.z, dir.x);
      const w = app.renderer.domElement.clientWidth, h = app.renderer.domElement.clientHeight;
      camera.aspect = w / h;
      const back = w / h < 1 ? 26 : 17;
      const want = new THREE.Vector3(craftPos.x + 1, 11, craftPos.z + back);
      if (t < 0.05) camPos.copy(want); else camPos.lerp(want, Math.min(1, dt * 2.5));
      camera.position.copy(camPos);
      camera.lookAt(craftPos.x + 1, -4.5, craftPos.z + 1 + (w / h < 1 ? 2 : 0));
      camera.updateProjectionMatrix();
      for (const i of isl) i.root.position.y = Math.sin(t * 0.7 + i.n) * 0.25;
      app.renderer.render(scene, camera);
    },
    dispose() { scene.clear(); },
  };
  const close = () => ui.remove();
  const maintenance = () => {
    const n = nextUnkeyed();
    const m = el('div', 'maint');
    m.innerHTML = `<div class="panel cloud"><h2>⚠️ חלון תחזוקה</h2><p style="font-size:19px">נגמר הזמן החופשי. הרחפת טסה לבד לאי ${n}: ${esc(ISLAND_INFO[n - 1].name)}.<br>שם השליט מחכה לכם עם השיעור הבא. שום התקדמות לא הולכת לאיבוד.</p><button class="btn teal">טסים ✈</button></div>`;
    ui.append(m);
    sfx('alarm');
    choose(n);
    m.querySelector('button')!.addEventListener('click', () => { if (ISLANDS[n]) { close(); start(n, 0, humans().some((s) => !profOf(s).lessons[n]) ? 'play' : 'play'); } else m.remove(); });
  };
  setActive(sceneObj);
}

function roundIsland(r: number, color: string): THREE.Object3D {
  const g = new THREE.Group();
  const top = mesh(geo.cyl(r, r * 0.95, 0.5, 20), '#cfe8b8', 0.03); top.position.y = -0.25; g.add(top);
  const rock = mesh(new THREE.ConeGeometry(r * 0.92, r * 1.4, 9), '#b39d86', 0.03); rock.rotation.x = Math.PI; rock.position.y = -0.5 - r * 0.7; g.add(rock);
  const band = mesh(geo.cyl(r * 1.005, r * 1.005, 0.12, 20), color, 0); band.position.y = -0.1; g.add(band);
  g.userData.kit = false;
  return g;
}
function skyTex() {
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256);
  gr.addColorStop(0, '#86c9f0'); gr.addColorStop(1, '#ffe4cf'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
