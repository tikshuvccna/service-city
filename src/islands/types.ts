import type { Logic, Shift } from '../game/shift';
import type { Q, RulerInfo, Tutor } from '../game/tutor';

export interface IslandLogic extends Logic {
  /** the ruler's lesson, played on this same map (tutorial mode) */
  lesson(T: Tutor): Promise<void>;
  /** where the ruler stands [x, z, faceDeg] */
  rulerAt: [number, number, number];
  /** spawn points for players */
  spawns: [number, number][];
}

export interface IslandDef {
  n: number;
  name: string;           // Hebrew island name
  topic: string;          // what it teaches (short)
  punch: string;          // what kind of game it is (short)
  ruler: RulerInfo;
  music: string;
  sky: [string, string];
  color: string;
  levels: [string, string, string];   // what bronze / silver / gold mean here
  perk: 'speed' | 'throw' | 'dash' | 'work';
  card: { title: string; text: string };
  quiz: Q[];
  make(G: Shift, level: number): IslandLogic;
}

export const PERK_NAME: Record<string, string> = { speed: 'נעלי רוח (+8% מהירות)', throw: 'זרוע ענן (+15% טווח זריקה)', dash: 'דאש סילון (+25% דאש)', work: 'ידיים זריזות (+20% מהירות עבודה)' };

export function rnd(a: number, b: number) { return a + Math.random() * (b - a); }
export function pick<T>(a: T[]): T { return a[Math.floor(Math.random() * a.length)]; }
