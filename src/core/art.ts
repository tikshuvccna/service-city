/** Scene pieces: characters, items, stations and islands. Uses Blender GLBs when present, else code-built stand-ins. */
import * as THREE from 'three';
import { charRig, kit, type CharRig, type PartName } from './models';
import { outlineMat, textTexture, toonGradient } from './toon';

export const PLAYER_COLORS = ['#ff6b5b', '#16b3a3', '#ffb81f', '#8e6cff'];
export const PLAYER_SHAPES = ['●', '▲', '■', '◆'];
export const INK = '#2a2036';

const matCache = new Map<string, THREE.MeshToonMaterial>();
export function toon(color: THREE.ColorRepresentation): THREE.MeshToonMaterial {
  const k = String(color);
  let m = matCache.get(k);
  if (!m) { m = new THREE.MeshToonMaterial({ color, gradientMap: toonGradient() }); matCache.set(k, m); }
  return m;
}
export function mesh(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, outline = 0.025): THREE.Mesh {
  const m = new THREE.Mesh(geo, toon(color));
  m.castShadow = true; m.receiveShadow = true;
  if (outline > 0) { const o = new THREE.Mesh(geo, outlineMat(outline)); o.raycast = () => {}; m.add(o); }
  return m;
}
const G = {
  box: (w: number, h: number, d: number, r = 0.08) => roundBox(w, h, d, r),
  sph: (r: number) => new THREE.SphereGeometry(r, 18, 12),
  cyl: (rt: number, rb: number, h: number, s = 18) => new THREE.CylinderGeometry(rt, rb, h, s),
  cap: (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 6, 12),
};
const rbCache = new Map<string, THREE.BufferGeometry>();
function roundBox(w: number, h: number, d: number, r: number): THREE.BufferGeometry {
  const k = [w, h, d, r].join(',');
  let g = rbCache.get(k);
  if (g) return g;
  const shape = new THREE.Shape();
  const rr = Math.min(r, w / 2, d / 2);
  shape.moveTo(-w / 2 + rr, -d / 2); shape.lineTo(w / 2 - rr, -d / 2); shape.quadraticCurveTo(w / 2, -d / 2, w / 2, -d / 2 + rr);
  shape.lineTo(w / 2, d / 2 - rr); shape.quadraticCurveTo(w / 2, d / 2, w / 2 - rr, d / 2); shape.lineTo(-w / 2 + rr, d / 2);
  shape.quadraticCurveTo(-w / 2, d / 2, -w / 2, d / 2 - rr); shape.lineTo(-w / 2, -d / 2 + rr); shape.quadraticCurveTo(-w / 2, -d / 2, -w / 2 + rr, -d / 2);
  const bev = Math.min(r, h / 3);
  g = new THREE.ExtrudeGeometry(shape, { depth: Math.max(0.001, h - bev * 2), bevelEnabled: bev > 0.005, bevelSize: bev * 0.7, bevelThickness: bev, bevelSegments: 2, curveSegments: 3 });
  g.rotateX(-Math.PI / 2); g.translate(0, bev, 0);
  g.computeVertexNormals();
  rbCache.set(k, g);
  return g;
}

// ------------------------------------------------------------------ labels
const labelCache = new Map<string, THREE.SpriteMaterial>();
export function label(text: string, o: { bg?: string; fg?: string; w?: number; h?: number; scale?: number; border?: string } = {}): THREE.Sprite {
  const key = [text, o.bg, o.fg, o.w, o.h, o.border].join('|');
  let m = labelCache.get(key);
  if (!m) {
    const rtl = /[֐-׿]/.test(text);
    m = new THREE.SpriteMaterial({ map: textTexture(text, { w: o.w ?? 256, h: o.h ?? 128, bg: o.bg ?? '#ffffff', fg: o.fg ?? INK, border: o.border ?? INK, rtl }), depthTest: false, transparent: true });
    labelCache.set(key, m);
  }
  const s = new THREE.Sprite(m);
  const sc = o.scale ?? 0.5;
  s.scale.set(sc * (o.w ?? 256) / (o.h ?? 128), sc, 1);
  s.renderOrder = 10;
  return s;
}

// ------------------------------------------------------------------ characters
export interface Figure { rig: CharRig; root: THREE.Group; height: number; hatSlot: THREE.Object3D }
export function figure(type: string, color?: string, color2?: string): Figure {
  const r = charRig(type, color, color2) ?? standIn(type, color ?? '#ff8a7a', color2);
  const hatSlot = new THREE.Group();
  hatSlot.position.y = r.headTop;
  r.parts.Head.add(hatSlot);
  return { rig: r, root: r.root, height: r.height, hatSlot };
}

function standIn(type: string, color: string, color2?: string): CharRig {
  const ruler = type.startsWith('ru_');
  const s = ruler ? 1.45 : 1;
  const root = new THREE.Group();
  const parts = {} as Record<PartName, THREE.Object3D>, rest = {} as Record<PartName, THREE.Vector3>;
  const pv = (n: PartName, x: number, y: number, z: number, parent: THREE.Object3D) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); parts[n] = g; rest[n] = g.position.clone(); return g; };
  const skin = '#ffe2c4';
  const body = pv('Body', 0, 0.38 * s, 0, root);
  body.add(posd(mesh(G.cap(0.24 * s, 0.22 * s), color), 0, 0.2 * s, 0));
  const head = pv('Head', 0, 0.5 * s, 0, body);
  head.add(posd(mesh(G.sph(0.25 * s), type === 'ru_raashan' ? '#9a8fb5' : skin), 0, 0.2 * s, 0));
  for (const sx of [-1, 1]) {
    head.add(posd(mesh(G.sph(0.05 * s), INK, 0), sx * 0.09 * s, 0.24 * s, -0.22 * s));
    const arm = pv(sx < 0 ? 'ArmL' : 'ArmR', sx * 0.3 * s, 0.36 * s, 0, body);
    arm.add(posd(mesh(G.cap(0.07 * s, 0.22 * s), color2 ?? color), 0, -0.16 * s, 0));
    const leg = pv(sx < 0 ? 'LegL' : 'LegR', sx * 0.12 * s, 0.32 * s, 0, root);
    leg.add(posd(mesh(G.cap(0.08 * s, 0.14 * s), INK), 0, -0.2 * s, 0));
  }
  if (ruler) { const crown = mesh(G.cyl(0.2 * s, 0.17 * s, 0.16 * s, 8), '#ffc94a'); crown.position.y = 0.48 * s; head.add(crown); }
  return { root, parts, rest, height: 1.1 * s, headTop: 0.45 * s };
}
function posd<T extends THREE.Object3D>(o: T, x: number, y: number, z: number): T { o.position.set(x, y, z); return o; }

// ------------------------------------------------------------------ hats (code-built cosmetics)
export const HATS: Record<string, { name: string; price: number; make: () => THREE.Object3D }> = {
  cap: { name: 'כובע שליחים', price: 40, make: () => { const g = new THREE.Group(); g.add(mesh(G.cyl(0.2, 0.22, 0.12), '#4cc3b5')); const v = mesh(G.box(0.3, 0.03, 0.18, 0.02), '#4cc3b5'); v.position.set(0, 0, -0.2); g.add(v); return g; } },
  beanie: { name: 'כומתה חמימה', price: 40, make: () => { const g = new THREE.Group(); g.add(mesh(G.sph(0.21).scale(1, 0.6, 1), '#ff8a7a')); const b = mesh(G.sph(0.06), '#fff4e0'); b.position.y = 0.14; g.add(b); return g; } },
  propeller: { name: 'כובע מדחף', price: 80, make: () => { const g = new THREE.Group(); g.add(mesh(G.sph(0.19).scale(1, 0.5, 1), '#ffc94a')); const p = mesh(G.box(0.5, 0.02, 0.07, 0.01), '#ff6b5b'); p.position.y = 0.14; p.name = 'spin'; g.add(p); return g; } },
  tophat: { name: 'מגבעת', price: 100, make: () => { const g = new THREE.Group(); g.add(mesh(G.cyl(0.3, 0.3, 0.03), INK)); const t = mesh(G.cyl(0.17, 0.18, 0.3), INK); t.position.y = 0.16; g.add(t); const b = mesh(G.cyl(0.185, 0.185, 0.05), '#ff6b5b'); b.position.y = 0.06; g.add(b); return g; } },
  flower: { name: 'פרח', price: 60, make: () => { const g = new THREE.Group(); for (let i = 0; i < 5; i++) { const p = mesh(G.sph(0.07), '#ff9ad5'); const a = i / 5 * Math.PI * 2; p.position.set(Math.cos(a) * 0.08, 0.04, Math.sin(a) * 0.08); g.add(p); } g.add(posd(mesh(G.sph(0.06), '#ffc94a'), 0, 0.06, 0)); return g; } },
  antenna: { name: 'אנטנה', price: 70, make: () => { const g = new THREE.Group(); g.add(posd(mesh(G.cyl(0.02, 0.02, 0.35), '#8d97a6'), 0, 0.17, 0)); g.add(posd(mesh(G.sph(0.06), '#ff6b5b'), 0, 0.37, 0)); return g; } },
  // ruler hats: won with gold
  r1: { name: 'כתר הנמל', price: -1, make: () => crown('#ffc94a', '#1f6fb5') },
  r2: { name: 'כתר הגשר', price: -1, make: () => crown('#ff8a7a', '#ffffff') },
  r3: { name: 'כובע הכרטיסן', price: -1, make: () => { const g = new THREE.Group(); g.add(mesh(G.cyl(0.22, 0.22, 0.16), '#2f4a7a')); g.add(posd(mesh(G.box(0.32, 0.03, 0.18, 0.02), INK), 0, -0.05, -0.2)); g.add(posd(mesh(G.sph(0.05), '#ffc94a'), 0, 0.05, -0.22)); return g; } },
  r4: { name: 'אוזניות הבמה', price: -1, make: () => { const g = new THREE.Group(); const arc = mesh(new THREE.TorusGeometry(0.26, 0.035, 6, 20, Math.PI), '#b9a6ff'); arc.position.y = -0.1; g.add(arc); for (const s of [-1, 1]) g.add(posd(mesh(G.cyl(0.09, 0.09, 0.08), '#ff6b5b').rotateZ(Math.PI / 2), s * 0.27, -0.12, 0)); return g; } },
  r5: { name: 'כתר הספרים', price: -1, make: () => { const g = new THREE.Group(); ['#ff8a7a', '#4cc3b5', '#ffc94a'].forEach((c, i) => g.add(posd(mesh(G.box(0.34 - i * 0.05, 0.08, 0.24 - i * 0.03, 0.02), c), 0, i * 0.085, 0))); return g; } },
  r6: { name: 'כתר המנעול', price: -1, make: () => { const g = crown('#4cc3b5', '#ffc94a'); g.add(posd(mesh(new THREE.TorusGeometry(0.07, 0.025, 6, 14, Math.PI), '#8d97a6'), 0, 0.28, 0)); return g; } },
  r7: { name: 'קסדת המעלית', price: -1, make: () => { const g = new THREE.Group(); g.add(mesh(G.sph(0.23).scale(1, 0.65, 1), '#ffc94a')); g.add(posd(mesh(G.cyl(0.29, 0.29, 0.03), '#ffc94a'), 0, -0.02, 0)); return g; } },
  r8: { name: 'כובע הדוורית', price: -1, make: () => { const g = new THREE.Group(); g.add(mesh(G.cyl(0.21, 0.23, 0.12), '#ff6b5b')); g.add(posd(mesh(G.box(0.16, 0.1, 0.02, 0.01), '#fff4e0'), 0, 0.02, -0.22)); return g; } },
  r9: { name: 'סרט ארבעת הצבעים', price: -1, make: () => { const g = new THREE.Group(); ['#ff6b5b', '#16b3a3', '#ffb81f', '#8e6cff'].forEach((c, i) => g.add(posd(mesh(new THREE.TorusGeometry(0.22, 0.025, 6, 20), c).rotateX(Math.PI / 2), 0, -0.04 + i * 0.03, 0))); return g; } },
  r10: { name: 'קסדת המהנדסת', price: -1, make: () => { const g = new THREE.Group(); g.add(mesh(G.sph(0.23).scale(1, 0.65, 1), '#4cc3b5')); for (const s of [-1, 1]) { g.add(posd(mesh(G.cyl(0.015, 0.015, 0.25), '#8d97a6'), s * 0.12, 0.2, 0)); g.add(posd(mesh(G.sph(0.04), '#ffc94a'), s * 0.12, 0.33, 0)); } return g; } },
  r11: { name: 'כתר עננה', price: -1, make: () => { const g = crown('#fff4e0', '#b9a6ff'); for (let i = 0; i < 3; i++) g.add(posd(mesh(G.sph(0.09), '#ffffff'), (i - 1) * 0.14, 0.24, 0)); return g; } },
};
function crown(c: string, gem: string) {
  const g = new THREE.Group();
  g.add(mesh(G.cyl(0.2, 0.19, 0.12, 10), c));
  for (let i = 0; i < 5; i++) { const a = i / 5 * Math.PI * 2; const sp = mesh(new THREE.ConeGeometry(0.05, 0.12, 5), c); sp.position.set(Math.cos(a) * 0.17, 0.11, Math.sin(a) * 0.17); g.add(sp); }
  g.add(posd(mesh(G.sph(0.045), gem, 0.01), 0, 0.02, -0.2));
  return g;
}
export function setHat(f: Figure, hat: string | null) {
  f.hatSlot.clear();
  if (hat && HATS[hat]) f.hatSlot.add(HATS[hat].make());
}

// ------------------------------------------------------------------ items
export function item(kind: string, color: string): THREE.Object3D {
  const k = kit(kind, color, 0.02);
  if (k) return k;
  switch (kind) {
    case 'it_bubble': { const m = mesh(G.sph(0.24), color, 0.015); m.position.y = 0.26; const g = new THREE.Group(); g.add(m); const h = mesh(G.sph(0.06), '#ffffff', 0); h.position.set(-0.08, 0.36, -0.12); g.add(h); return g; }
    case 'it_letter': return lift(mesh(G.box(0.46, 0.08, 0.32, 0.02), color), 0);
    case 'it_scroll': { const m = mesh(G.cyl(0.1, 0.1, 0.5, 12), color); m.rotation.z = Math.PI / 2; m.position.y = 0.1; const g = new THREE.Group(); g.add(m); return g; }
    case 'it_card': return lift(mesh(G.box(0.36, 0.06, 0.26, 0.02), color), 0);
    case 'it_page': return lift(mesh(G.box(0.4, 0.06, 0.5, 0.02), color), 0);
    case 'it_part': return lift(mesh(G.box(0.36, 0.12, 0.36, 0.04), color), 0);
    case 'it_block': return lift(mesh(G.box(0.46, 0.3, 0.34, 0.06), color), 0);
    case 'it_file': return lift(mesh(G.box(0.48, 0.36, 0.36, 0.04), color), 0);
    case 'it_segment': return lift(mesh(G.box(0.5, 0.34, 0.36, 0.05), color), 0);
    default: return lift(mesh(G.box(0.5, 0.42, 0.5, 0.06), color), 0); // it_crate
  }
}
function lift(m: THREE.Mesh, y: number) { const g = new THREE.Group(); m.position.y = y; g.add(m); return g; }

// ------------------------------------------------------------------ stations
/** A station body. w,d = footprint (x,z); returns a group with the base at y=0. */
export function station(kind: string, color: string, w = 1, d = 1, h = 0.9): THREE.Object3D {
  const k = kit(kind, color, 0.03);
  if (k) {
    // fit the kit piece to the footprint we need (keep proportions within reason)
    const g = new THREE.Group();
    const box = new THREE.Box3().setFromObject(k);
    const sz = box.getSize(new THREE.Vector3());
    const sx = sz.x > 0.01 ? w / sz.x : 1, sz2 = sz.z > 0.01 ? d / sz.z : 1;
    const cl = (v: number) => Math.max(0.55, Math.min(1.8, v));
    const s = Math.min(sx, sz2);
    k.scale.set(cl(sx), cl(Math.max(0.8, Math.min(1.3, s))), cl(sz2));
    g.add(k);
    return g;
  }
  const g = new THREE.Group();
  switch (kind) {
    case 'st_dock': { g.add(mesh(G.box(w, 0.3, d, 0.05), '#c99a6b')); const band = mesh(G.box(w * 0.98, 0.08, 0.2, 0.03), color); band.position.set(0, 0.3, -d / 2 + 0.15); g.add(band); for (const s of [-1, 1]) g.add(posd(mesh(G.cyl(0.12, 0.14, 0.5), INK), s * (w / 2 - 0.2), 0.3, d / 2 - 0.2)); break; }
    case 'st_conveyor': { g.add(mesh(G.box(w, 0.45, d, 0.04), '#6c6f86')); const belt = mesh(G.box(w * 0.98, 0.04, d * 0.86, 0.02), '#3b3d52', 0); belt.position.y = 0.45; g.add(belt); break; }
    case 'st_pad': { g.add(mesh(G.cyl(w / 2, w / 2, 0.08, 24), '#fff4e0')); g.add(posd(mesh(G.cyl(w / 2 * 0.8, w / 2 * 0.8, 0.1, 24), color), 0, 0.02, 0)); break; }
    case 'st_house': { g.add(mesh(G.box(w, 1.2, d, 0.08), '#fff4e0')); const roof = mesh(new THREE.ConeGeometry(w * 0.75, 0.7, 4), color); roof.rotation.y = Math.PI / 4; roof.position.y = 1.55; g.add(roof); g.add(posd(mesh(G.box(w * 0.5, 0.45, 0.05, 0.02), '#9fd8ff', 0.01), 0, 0.65, d / 2 + 0.01)); break; }
    case 'st_bin': { g.add(mesh(G.cyl(w / 2 * 0.85, w / 2 * 0.7, h, 14), color)); break; }
    case 'st_board': { g.add(mesh(G.box(w, h, 0.12, 0.03), color)); for (const s of [-1, 1]) g.add(posd(mesh(G.box(0.08, 0.5, 0.08, 0.02), INK), s * (w / 2 - 0.15), -0.4, 0)); g.children[0].position.y = 0.5; break; }
    case 'st_tower': { g.add(mesh(G.cyl(w / 2 * 0.7, w / 2, h, 8), color)); g.add(posd(mesh(new THREE.ConeGeometry(w / 2 * 0.85, 0.8, 8), '#fff4e0'), 0, h + 0.4, 0)); break; }
    default: { g.add(mesh(G.box(w, h, d, 0.07), '#fff4e0')); const top = mesh(G.box(w * 1.02, 0.1, d * 1.02, 0.04), color); top.position.y = h - 0.05; g.add(top); }
  }
  return g;
}

// ------------------------------------------------------------------ floors and islands
export function floorRect(w: number, d: number, top: string, side = '#c8b6a0', thick = 0.6): THREE.Object3D {
  const g = new THREE.Group();
  const s = mesh(G.box(w, thick, d, 0.18), side, 0.03);
  s.position.y = -thick; g.add(s);
  const t = mesh(G.box(w - 0.06, 0.06, d - 0.06, 0.15), top, 0);
  t.position.y = -0.05; t.receiveShadow = true; g.add(t);
  // a little rocky underside
  const rock = mesh(new THREE.ConeGeometry(Math.min(w, d) * 0.45, Math.min(w, d) * 0.5, 7), '#a5917d', 0.03);
  rock.rotation.x = Math.PI; rock.position.y = -thick - Math.min(w, d) * 0.25; rock.scale.x = w / Math.min(w, d) * 0.9; rock.scale.z = d / Math.min(w, d) * 0.9;
  g.add(rock);
  return g;
}
export function cloudPuff(scale = 1): THREE.Object3D {
  const k = kit('env_cloud', undefined, 0);
  if (k) { k.scale.setScalar(scale); return k; }
  const g = new THREE.Group();
  for (let i = 0; i < 5; i++) { const m = mesh(G.sph(0.8 + Math.random() * 0.6), '#ffffff', 0); m.position.set((i - 2) * 0.9, Math.random() * 0.4, Math.random() - 0.5); g.add(m); }
  g.scale.setScalar(scale);
  return g;
}
export function deco(kind: string, color = '#4cc3b5'): THREE.Object3D {
  const k = kit(kind, color, 0.03);
  if (k) return k;
  const g = new THREE.Group();
  if (kind === 'env_tree') { g.add(posd(mesh(G.cyl(0.08, 0.12, 0.8), '#a5774f'), 0, 0.4, 0)); g.add(posd(mesh(G.sph(0.55), '#7fcf8a'), 0, 1.1, 0)); }
  else if (kind === 'env_lamp') { g.add(posd(mesh(G.cyl(0.05, 0.07, 1.8), INK), 0, 0.9, 0)); g.add(posd(mesh(G.sph(0.16), '#ffe9a8', 0.01), 0, 1.85, 0)); }
  else if (kind === 'env_flag') { g.add(posd(mesh(G.cyl(0.03, 0.03, 1.6), INK), 0, 0.8, 0)); g.add(posd(mesh(G.box(0.5, 0.3, 0.03, 0.01), color), 0.27, 1.4, 0)); }
  else if (kind === 'env_bridge') { g.add(mesh(G.box(1, 0.12, 2, 0.03), '#c99a6b')); g.children[0].position.y = -0.1; }
  else if (kind === 'env_rail') { for (const s of [-1, 1]) g.add(posd(mesh(G.box(1, 0.06, 0.08, 0.01), '#8d97a6', 0), 0, 0.02, s * 0.3)); }
  else if (kind === 'env_hovercraft') { g.add(posd(mesh(G.box(2.4, 0.5, 1.4, 0.25), color), 0, 0.5, 0)); g.add(posd(mesh(G.box(1.2, 0.5, 1.0, 0.2), '#fff4e0'), -0.2, 0.95, 0)); for (const s of [-1, 1]) g.add(posd(mesh(G.cyl(0.35, 0.35, 0.12), INK), 1.0, 0.25, s * 0.6)); }
  else if (kind === 'env_balloon') { g.add(posd(mesh(G.sph(1), color), 0, 2.4, 0)); g.add(posd(mesh(G.box(0.6, 0.4, 0.6, 0.05), '#c99a6b'), 0, 0.9, 0)); }
  else g.add(mesh(G.box(0.5, 0.5, 0.5), color));
  return g;
}
export { G as geo };
