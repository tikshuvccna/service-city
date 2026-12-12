/** Shared app state: renderer, the crew (seats + profiles), the active scene and the free-time clock. */
import * as THREE from 'three';
import type { Seat } from './game/shift';
import { profile, saveData, save, type Profile } from './core/save';

export interface Scene3D { update(dt: number): void; dispose?(): void }

export const app = {
  renderer: null as unknown as THREE.WebGLRenderer,
  seats: [] as Seat[],
  active: null as Scene3D | null,
  freeTime: 0,           // seconds of free play since the last lesson
  FREE_LIMIT: 600,
  quality: 1,
  test: new URLSearchParams(location.search),
  phase: 'title' as string,
  log: [] as string[],
  shift: null as unknown,
};

export function humans(): Seat[] { return app.seats.filter((s) => s.dev !== 'bot'); }
export function profOf(s: Seat): Profile { return profile(s.name); }
export function crewProfiles(): Profile[] { return humans().map(profOf); }
export function setActive(s: Scene3D | null) { app.active?.dispose?.(); app.active = s; }

/** Island n is open if n == 1, or any crew member holds the key of island n-1. */
export function islandOpen(n: number): boolean {
  if (n <= 1) return true;
  if (app.test.has('all')) return true;
  return crewProfiles().some((p) => p.keys[n - 1]);
}
/** Highest level (0-2) the crew may start: bronze always, silver after any bronze, gold after any silver. */
export function maxLevel(n: number): number {
  if (app.test.has('all')) return 2;
  const best = Math.max(0, ...crewProfiles().map((p) => p.medals[n]));
  return Math.min(2, best);
}
export function nextUnkeyed(): number {
  for (let n = 1; n <= 11; n++) if (!crewProfiles().every((p) => p.keys[n])) return n;
  return 11;
}
export function setQuality(q: number) {
  app.quality = q;
  const r = app.renderer;
  r.setPixelRatio(Math.min(window.devicePixelRatio, q === 0 ? 0.75 : q === 1 ? 1 : 1.5));
  r.shadowMap.enabled = q > 0;
  saveData().quality = q; save();
}
