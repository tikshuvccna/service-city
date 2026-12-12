/**
 * Model library. Every GLB is baked once into flat arrays with vertex colours, so a kit piece is one draw call and a
 * character is six (one per body part). 'Paint' and 'Paint2' vertices are recoloured per instance.
 * Models listed in public/assets/models/manifest.json are loaded; anything missing falls back to a simple shape
 * built in code (see placeholders in art.ts), so the game runs before the art is finished.
 */
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { outlineMat, toonVC } from './toon';

interface Baked { pos: THREE.BufferAttribute; nor: THREE.BufferAttribute; col: Float32Array; role: Uint8Array; box: THREE.Box3 }
const ROLE: Record<string, number> = { Paint: 1, Paint2: 2 };
const WHITE = new THREE.Color(1, 1, 1);

function bake(meshes: THREE.Mesh[], inv: THREE.Matrix4 | null): Baked {
  const pos: number[] = [], nor: number[] = [], col: number[] = [], role: number[] = [];
  const m4 = new THREE.Matrix4(), n3 = new THREE.Matrix3(), v = new THREE.Vector3(), n = new THREE.Vector3();
  const box = new THREE.Box3();
  for (const mesh of meshes) {
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    const g0 = mesh.geometry;
    const groups = g0.groups.length ? g0.groups : [{ start: 0, count: g0.index ? g0.index.count : g0.getAttribute('position').count, materialIndex: 0 }];
    const idx = g0.index;
    const p = g0.getAttribute('position'), nr = g0.getAttribute('normal');
    if (!nr) g0.computeVertexNormals();
    const nrm = g0.getAttribute('normal');
    m4.copy(mesh.matrixWorld);
    if (inv) m4.premultiply(inv);
    n3.getNormalMatrix(m4);
    for (const gr of groups) {
      const mat = mats[gr.materialIndex ?? 0] as THREE.MeshStandardMaterial;
      const r = ROLE[(mat?.name ?? '').replace(/\.\d+$/, '')] ?? 0;
      const c = mat?.color ? mat.color.clone() : WHITE.clone();
      if (mat?.emissive && mat.emissive.r + mat.emissive.g + mat.emissive.b > 0.05) c.lerp(WHITE, 0.25);
      for (let k = gr.start; k < gr.start + gr.count; k++) {
        const i = idx ? idx.getX(k) : k;
        v.fromBufferAttribute(p, i).applyMatrix4(m4);
        n.fromBufferAttribute(nrm, i).applyMatrix3(n3).normalize();
        pos.push(v.x, v.y, v.z); nor.push(n.x, n.y, n.z); col.push(c.r, c.g, c.b); role.push(r);
        box.expandByPoint(v);
      }
    }
  }
  return {
    pos: new THREE.BufferAttribute(new Float32Array(pos), 3), nor: new THREE.BufferAttribute(new Float32Array(nor), 3),
    col: new Float32Array(col), role: new Uint8Array(role), box,
  };
}

function geometry(b: Baked, tint?: THREE.ColorRepresentation, tint2?: THREE.ColorRepresentation): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', b.pos);
  g.setAttribute('normal', b.nor);
  let col = b.col;
  if (tint !== undefined || tint2 !== undefined) {
    col = new Float32Array(b.col);
    const t1 = tint !== undefined ? new THREE.Color(tint) : null, t2 = tint2 !== undefined ? new THREE.Color(tint2) : null;
    for (let i = 0; i < b.role.length; i++) {
      const t = b.role[i] === 1 ? t1 : b.role[i] === 2 ? t2 : null;
      if (t) { col[i * 3] = t.r; col[i * 3 + 1] = t.g; col[i * 3 + 2] = t.b; }
    }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeBoundingSphere();
  return g;
}

export function meshOf(geo: THREE.BufferGeometry, outline: number): THREE.Mesh {
  const m = new THREE.Mesh(geo, toonVC());
  m.castShadow = true;
  if (outline > 0) {
    const ol = new THREE.Mesh(geo, outlineMat(outline));
    ol.raycast = () => {};
    m.add(ol);
  }
  return m;
}

export const PARTS = ['Body', 'Head', 'ArmL', 'ArmR', 'LegL', 'LegR'] as const;
export type PartName = typeof PARTS[number];
interface CharTpl { parts: { name: PartName; parent: 'root' | 'Body'; pos: THREE.Vector3; baked: Baked }[]; height: number }
const kits = new Map<string, Baked>();
const chars = new Map<string, CharTpl>();

const isMesh = (o: THREE.Object3D): o is THREE.Mesh => (o as THREE.Mesh).isMesh === true;

export async function loadModels(onProgress?: (f: number) => void): Promise<void> {
  let list: string[] = [];
  try {
    const r = await fetch('./assets/models/manifest.json', { cache: 'no-cache' });
    if (r.ok) list = await r.json();
  } catch { /* no models yet */ }
  const loader = new GLTFLoader();
  let done = 0;
  await Promise.all(list.map(async (name) => {
    try {
      const g = await loader.loadAsync('./assets/models/' + name + '.glb');
      const scene = g.scene;
      scene.updateMatrixWorld(true);
      const body = scene.getObjectByName('Body');
      if ((name.startsWith('cr_') || name.startsWith('ru_')) && body) {
        const tpl: CharTpl = { parts: [], height: 1 };
        const all = new THREE.Box3();
        for (const pn of PARTS) {
          const node = scene.getObjectByName(pn);
          if (!node) throw new Error(name + ': missing ' + pn);
          const ms: THREE.Mesh[] = [];
          const walk = (o: THREE.Object3D) => {
            if (isMesh(o)) ms.push(o);
            for (const c of o.children) if (!(PARTS as readonly string[]).includes(c.name)) walk(c);
          };
          walk(node);
          const baked = bake(ms, node.matrixWorld.clone().invert());
          tpl.parts.push({ name: pn, parent: pn === 'Head' || pn.startsWith('Arm') ? 'Body' : 'root', pos: node.position.clone(), baked });
          for (const m of ms) all.expandByObject(m);
        }
        tpl.height = Math.max(0.3, all.max.y);
        chars.set(name, tpl);
      } else {
        const ms: THREE.Mesh[] = [];
        scene.traverse((o) => { if (isMesh(o)) ms.push(o); });
        kits.set(name, bake(ms, null));
      }
    } catch (e) {
      console.warn('model failed', name, e);
    }
    done++;
    onProgress?.(done / Math.max(1, list.length));
  }));
}

export const hasKit = (n: string) => kits.has(n);
export const hasChar = (n: string) => chars.has(n);
export const kitBox = (n: string) => kits.get(n)?.box.clone() ?? null;

const geoCache = new Map<string, THREE.BufferGeometry>();
function cached(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) { g = make(); geoCache.set(key, g); }
  return g;
}

/** A static kit piece as one mesh (plus outline), or null if the model is not available. */
export function kit(name: string, tint?: THREE.ColorRepresentation, outline = 0.03, tint2?: THREE.ColorRepresentation): THREE.Mesh | null {
  const k = kits.get(name);
  if (!k) return null;
  return meshOf(cached(name + '|' + String(tint) + '|' + String(tint2), () => geometry(k, tint, tint2)), outline);
}

export interface CharRig { root: THREE.Group; parts: Record<PartName, THREE.Object3D>; rest: Record<PartName, THREE.Vector3>; height: number; headTop: number }
export function charRig(type: string, tint?: THREE.ColorRepresentation, tint2?: THREE.ColorRepresentation): CharRig | null {
  const tpl = chars.get(type);
  if (!tpl) return null;
  const root = new THREE.Group();
  const parts = {} as Record<PartName, THREE.Object3D>, rest = {} as Record<PartName, THREE.Vector3>;
  for (const p of tpl.parts) {
    const m = meshOf(cached(type + '.' + p.name + '|' + String(tint) + '|' + String(tint2), () => geometry(p.baked, tint, tint2)), 0.02);
    const pivot = new THREE.Group();
    pivot.add(m);
    pivot.position.copy(p.pos);
    parts[p.name] = pivot; rest[p.name] = p.pos.clone();
  }
  // glTF child positions (Head, ArmL, ArmR) are already local to Body.
  for (const p of tpl.parts) (p.parent === 'Body' ? parts.Body : root).add(parts[p.name]);
  const head = tpl.parts.find((p) => p.name === 'Head')!;
  return { root, parts, rest, height: tpl.height, headTop: head.baked.box.max.y };
}
