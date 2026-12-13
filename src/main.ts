import * as THREE from 'three';
import './style.css';
import { app, setActive, setQuality, humans, profOf } from './app';
import { loadModels } from './core/models';
import { attachMouse, beginFrame, endFrame, joinPresses } from './core/input';
import { audioInit, playMusic, sfx } from './core/audio';
import { saveData, grantKeys } from './core/save';
import { runHooks, el } from './ui/dom';
import { showLobby } from './ui/lobby';
import { showMap } from './ui/map';
import { openSettings, openCredits } from './ui/panels';
import { runIsland } from './flow';
import { cloudPuff, figure, floorRect, PLAYER_COLORS } from './core/art';
import './islands/all';

async function boot() {
  const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('game')!.append(renderer.domElement);
  app.renderer = renderer;
  const resize = () => renderer.setSize(window.innerWidth, window.innerHeight);
  resize(); window.addEventListener('resize', resize);
  let q = saveData().quality;
  if (q < 0) q = (navigator.hardwareConcurrency ?? 4) <= 4 || /Mobi|Android|CrOS/.test(navigator.userAgent) ? 0 : 1;
  if (app.test.has('q')) q = +app.test.get('q')!;
  setQuality(q);
  attachMouse(renderer.domElement);
  const loading = el('div', 'loading', '<div>עננה נטענת…<div class="bar"><i></i></div></div>');
  document.getElementById('screen')!.append(loading);
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 2500))]);
  await loadModels((f) => { (loading.querySelector('.bar i') as HTMLElement).style.width = f * 100 + '%'; });
  loading.remove();

  let last = performance.now();
  const loop = (now: number) => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    beginFrame(dt);
    runHooks(dt);
    app.active?.update(dt);
    endFrame();
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
  (window as unknown as { SC: unknown }).SC = { app, humans, profOf, grantKeys };

  if (app.test.has('crew')) { audioInit(); showLobby(toMap); return; }
  title();
}

function title() {
  const scene = new THREE.Scene();
  const c = document.createElement('canvas'); c.width = 4; c.height = 256;
  const g = c.getContext('2d')!; const gr = g.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, '#86c9f0'); gr.addColorStop(1, '#ffe4cf'); g.fillStyle = gr; g.fillRect(0, 0, 4, 256);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; scene.background = tex;
  scene.add(new THREE.HemisphereLight('#ffffff', '#b8a7d9', 1.6));
  const sun = new THREE.DirectionalLight('#fff1dc', 2); sun.position.set(-5, 10, 8); scene.add(sun);
  const clouds: THREE.Object3D[] = [];
  for (let i = 0; i < 30; i++) { const cl = cloudPuff(1 + Math.random() * 2.5); cl.position.set((Math.random() - 0.5) * 60, -3 - Math.random() * 10, -Math.random() * 30); scene.add(cl); clouds.push(cl); }
  const isl = floorRect(8, 5, '#cfe8b8'); isl.position.set(0, -1.6, -2); scene.add(isl);
  const figs = [1, 3, 5, 7].map((n, i) => { const f = figure('cr_' + n, PLAYER_COLORS[i], '#fff4e0'); f.root.position.set(-2.4 + i * 1.6, -1.6, -1.4); scene.add(f.root); return f; });
  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  const ui = el('div', 'title-screen');
  ui.innerHTML = `<div class="logo">עיר השירותים<small>צוות הכוננות של עננה</small></div>
    <div class="title-btns"><button class="btn teal start">▶ מתחילים</button><button class="btn alt set">⚙️ הגדרות</button><button class="btn alt cred">ℹ️ על המשחק</button></div>
    <div class="foot">1-4 שחקנים על מחשב אחד · מקלדת, עכבר או בקר · כל אחד לוחץ על מקש כדי להצטרף</div>`;
  document.getElementById('screen')!.append(ui);
  const go = () => { audioInit(); sfx('open'); ui.remove(); showLobby(toMap); };
  ui.querySelector<HTMLButtonElement>('.start')!.onclick = go;
  ui.querySelector<HTMLButtonElement>('.set')!.onclick = () => { audioInit(); openSettings(); };
  ui.querySelector<HTMLButtonElement>('.cred')!.onclick = () => openCredits();
  let t = 0;
  setActive({
    update(dt) {
      t += dt;
      if (joinPresses().length && ui.isConnected && !document.querySelector('.panel-wrap')) go();
      for (const cl of clouds) { cl.position.x += dt * 0.6; if (cl.position.x > 32) cl.position.x = -32; }
      figs.forEach((f, i) => { f.rig.parts.Body.position.y = f.rig.rest.Body.y + Math.abs(Math.sin(t * 3 + i)) * 0.08; f.rig.parts.ArmL.rotation.x = Math.sin(t * 3 + i) * 0.5 + 0.6; f.root.rotation.y = Math.PI + Math.sin(t * 0.8 + i) * 0.4; });
      const w = app.renderer.domElement.clientWidth, h = app.renderer.domElement.clientHeight;
      camera.aspect = w / h; camera.position.set(0, 0.4, w / h < 1 ? 11 : 6.5); camera.lookAt(0, -0.6, -2); camera.updateProjectionMatrix();
      app.renderer.render(scene, camera);
    },
    dispose() { scene.clear(); },
  });
  playMusic('menu');
}

function toMap(forceNext = false) {
  if (app.test.has('keys')) for (const s of humans()) grantKeys(profOf(s), +app.test.get('keys')!);
  const isl = app.test.get('island');
  if (isl && !(toMap as unknown as { did?: boolean }).did) {
    (toMap as unknown as { did?: boolean }).did = true;
    void runIsland(+isl, +(app.test.get('level') ?? 0), (app.test.get('mode') as 'play') ?? 'play', () => toMap());
    return;
  }
  setActive(null);
  app.phase = 'map';
  showMap((n, level, mode) => { void runIsland(n, level, mode, () => toMap(app.freeTime >= app.FREE_LIMIT)); }, { forceNext });
}

void boot();
