/** The crew lobby: up to 4 players join with their own key set, the mouse or a gamepad; empty seats can be bots. */
import * as THREE from 'three';
import { app, setActive, type Scene3D } from '../app';
import { figure, setHat, floorRect, cloudPuff, PLAYER_COLORS, PLAYER_SHAPES, deco, type Figure } from '../core/art';
import { joinPresses, readPad, KEYLABEL, type DeviceId, pressedCode } from '../core/input';
import { profile, profileNames, saveData, save } from '../core/save';
import { sfx, playMusic } from '../core/audio';
import { el, esc } from './dom';
import type { Seat } from '../game/shift';

const CHAR_NAMES = ['ענני', 'פנסי', 'מטוסית', 'בלוני', 'עפיפון', 'פעמונית', 'קומקומי', 'נבטי'];

interface Slot { dev: DeviceId | null; name: string; char: number; fig: Figure | null }

export function showLobby(onGo: () => void) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#9fd4f2');
  scene.fog = new THREE.Fog('#ffe4cf', 18, 60);
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8a7d9', 1.6));
  const sun = new THREE.DirectionalLight('#fff1dc', 2.2); sun.position.set(-4, 10, 8); scene.add(sun);
  const isl = floorRect(14, 6, '#cfe8b8'); scene.add(isl);
  for (let i = 0; i < 14; i++) { const c = cloudPuff(1 + Math.random() * 2); c.position.set((Math.random() - 0.5) * 50, -4 - Math.random() * 5, (Math.random() - 0.5) * 30 - 6); scene.add(c); }
  const pads: THREE.Mesh[] = [];
  for (let i = 0; i < 4; i++) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.8, 0.14, 28), new THREE.MeshToonMaterial({ color: PLAYER_COLORS[i] }));
    pad.position.set(4.5 - i * 3, 0.07, 0.6); scene.add(pad); pads.push(pad);
  }
  const hc = deco('env_hovercraft', saveData().craft); hc.position.set(-6.2, 0, -1.6); hc.rotation.y = 0.5; scene.add(hc);
  const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 200);
  const slots: Slot[] = [0, 1, 2, 3].map(() => ({ dev: null, name: '', char: 1, fig: null }));
  const last = saveData().last;
  let bots = 1;

  const ui = el('div', 'lobby');
  ui.innerHTML = `<h2>מי בצוות?</h2><div class="slots"></div>
  <div class="lobby-bar"><label>בוטים שעוזרים: <select class="bots"><option value="0">0</option><option value="1">1</option><option value="2">2</option><option value="3">3</option></select></label>
  <button class="btn small alt mouse-join">🖱️ הצטרפות עם עכבר</button>
  <button class="btn teal go">יוצאים לדרך ✈ <small>(רווח)</small></button><button class="btn small alt back">חזרה</button></div>`;
  document.getElementById('screen')!.append(ui);
  const slotsEl = ui.querySelector('.slots')!;
  const botsSel = ui.querySelector<HTMLSelectElement>('.bots')!;
  botsSel.value = String(bots);
  botsSel.onchange = () => { bots = +botsSel.value; };
  const dl = el('datalist'); dl.id = 'profiles'; dl.innerHTML = profileNames().map((n) => `<option value="${esc(n)}">`).join(''); ui.append(dl);

  const draw = () => {
    slotsEl.innerHTML = '';
    slots.forEach((s, i) => {
      const d = el('div', 'slot' + (s.dev ? ' on' : ''));
      d.style.setProperty('--c', PLAYER_COLORS[i]);
      if (!s.dev) {
        d.innerHTML = `<div class="badge">${PLAYER_SHAPES[i]}</div><div class="empty"><b>מקום פנוי</b><br>לוחצים על מקש מהסט שלכם:<br>E/R/Q · ./,// · O/P/U · 9/+/7<br>או כפתור בבקר</div>`;
      } else {
        d.innerHTML = `<div class="badge">${PLAYER_SHAPES[i]}</div>
          <input list="profiles" maxlength="14" value="${esc(s.name)}" placeholder="השם שלך">
          <div class="chars"><button data-d="1">‹</button><span>${CHAR_NAMES[s.char - 1]}</span><button data-d="-1">›</button></div>
          <div class="how">${esc(KEYLABEL[s.dev] ?? '')}</div>
          <button class="btn small alt leave">יציאה</button>`;
        const inp = d.querySelector('input')!;
        inp.oninput = () => { s.name = inp.value; };
        inp.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Enter') inp.blur(); };
        inp.onchange = () => { const p = profileNames().includes(inp.value.trim()) ? profile(inp.value.trim()) : null; if (p) { s.char = p.char; placeFig(i); draw(); } };
        d.querySelectorAll<HTMLButtonElement>('.chars button').forEach((b) => b.onclick = () => cycle(i, +b.dataset.d!));
        d.querySelector<HTMLButtonElement>('.leave')!.onclick = () => leave(i);
      }
      slotsEl.append(d);
    });
  };
  const placeFig = (i: number) => {
    const s = slots[i];
    if (s.fig) scene.remove(s.fig.root);
    s.fig = null;
    if (!s.dev) return;
    s.fig = figure('cr_' + s.char, PLAYER_COLORS[i], '#fff4e0');
    const p = profileNames().includes(s.name.trim()) ? profile(s.name.trim()) : null;
    if (p) setHat(s.fig, p.hat);
    s.fig.root.position.set(4.5 - i * 3, 0.14, 0.6);
    s.fig.root.rotation.y = 0;
    scene.add(s.fig.root);
  };
  const cycle = (i: number, d: number) => { const s = slots[i]; s.char = ((s.char - 1 + d + 8) % 8) + 1; sfx('click'); placeFig(i); draw(); };
  const join = (dev: DeviceId) => {
    if (slots.some((s) => s.dev === dev)) return;
    const i = slots.findIndex((s) => !s.dev);
    if (i < 0) return;
    const s = slots[i];
    s.dev = dev; s.name = last[i] ?? ''; s.char = (i * 2) % 8 + 1;
    if (s.name && profileNames().includes(s.name)) s.char = profile(s.name).char;
    if (!s.name) s.name = 'שחקן ' + (i + 1);
    sfx('open'); placeFig(i); draw();
    const hum = slots.filter((x) => x.dev).length;
    if (hum + bots > 4) { bots = Math.max(0, 4 - hum); botsSel.value = String(bots); }
    if (hum >= 2 && bots === 1 && +botsSel.value === 1) { bots = 0; botsSel.value = '0'; }
  };
  const leave = (i: number) => { slots[i].dev = null; placeFig(i); draw(); sfx('drop'); };
  ui.querySelector<HTMLButtonElement>('.mouse-join')!.onclick = () => join('mouse');
  ui.querySelector<HTMLButtonElement>('.back')!.onclick = () => { close(); location.reload(); };
  const go = () => {
    const joined = slots.map((s, i) => ({ s, i })).filter((x) => x.s.dev);
    if (!joined.length) { sfx('bad'); return; }
    const seats: Seat[] = [];
    const names: string[] = [];
    for (const { s, i } of joined) {
      let name = s.name.trim() || 'שחקן ' + (i + 1);
      while (names.includes(name)) name += '+';
      names.push(name);
      const p = profile(name); p.char = s.char;
      seats.push({ dev: s.dev!, name, char: s.char, hat: p.hat, perks: p.perks, idx: i });
    }
    const free = [0, 1, 2, 3].filter((i) => !slots[i].dev);
    for (let b = 0; b < Math.min(bots, free.length); b++) {
      const idx = free[b];
      seats.push({ dev: 'bot', name: 'בוט ' + ['א', 'ב', 'ג'][b], char: ((idx * 3 + 4) % 8) + 1, hat: null, perks: [], idx });
    }
    saveData().last = slots.map((s) => s.name);
    save();
    app.seats = seats;
    close();
    onGo();
  };
  ui.querySelector<HTMLButtonElement>('.go')!.onclick = go;

  // auto-join for tests: ?crew=kbA,kbB&bots=1
  const crew = app.test.get('crew');
  if (crew) { crew.split(',').forEach((d) => join(d as DeviceId)); if (app.test.has('bots')) { bots = +app.test.get('bots')!; botsSel.value = String(bots); } }

  draw();
  playMusic('menu');
  let t = 0;
  const sceneObj: Scene3D = {
    update(dt) {
      t += dt;
      for (const dev of joinPresses()) {
        if (!slots.some((s) => s.dev === dev)) join(dev);
      }
      slots.forEach((s, i) => {
        if (!s.dev || s.dev === 'mouse') return;
        const p = readPad(s.dev);
        if (p.nav === 'left') cycle(i, 1); else if (p.nav === 'right') cycle(i, -1);
        if (s.fig) { s.fig.root.rotation.y = Math.sin(t * 1.3 + i) * 0.5; s.fig.rig.parts.Body.position.y = s.fig.rig.rest.Body.y + Math.abs(Math.sin(t * 4 + i)) * 0.05; s.fig.rig.parts.ArmR.rotation.x = Math.sin(t * 5 + i) * 0.4 - 0.4; }
      });
      if (pressedCode('Space') && document.activeElement?.tagName !== 'INPUT' && slots.some((s) => s.dev)) go();
      hc.position.y = Math.sin(t * 1.5) * 0.15 + 0.2;
      if (app.test.has('auto') && t > 0.8 && slots.some((s) => s.dev)) go();
      const w = app.renderer.domElement.clientWidth, h = app.renderer.domElement.clientHeight;
      camera.aspect = w / h;
      const dist = w / h < 1 ? 17 : 11.5;
      camera.position.set(0, 3.6, dist + 1.5); camera.lookAt(0, -1.1, -0.4); camera.updateProjectionMatrix();
      app.renderer.render(scene, camera);
    },
    dispose() { scene.clear(); },
  };
  const close = () => { ui.remove(); };
  setActive(sceneObj);
}
