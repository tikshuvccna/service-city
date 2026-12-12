/** Local save: one profile per student name (keys, medals, quiz scores, coins, hats, cards). */
export const ISLANDS = 11;

export interface Profile {
  name: string;
  char: number;              // crew model 1..8
  hat: string | null;
  coins: number;
  keys: boolean[];           // ruler's key per island
  medals: number[];          // 0 none, 1 bronze, 2 silver, 3 gold (best shift level passed)
  stars: number[][];         // [island][level] best stars 0-3
  best: number[][];          // [island][level] best score
  quiz: number[];            // best ruler's-challenge percent per island (-1 = never)
  checks: number[];          // in-level check questions answered right / asked (per island, packed right*100+asked)
  hats: string[];
  perks: string[];
  cards: boolean[];
  lessons: boolean[];       // saw the ruler's lesson
  playSec: number;
  lessonSec: number;
  created: number;
}

export interface SaveData { profiles: Record<string, Profile>; last: string[]; craft: string; assist: boolean; quality: number }
const KEY = 'sc.save.v1';

function blank(name: string): Profile {
  const z = () => Array.from({ length: ISLANDS + 1 }, () => [0, 0, 0]);
  return {
    name, char: 1, hat: null, coins: 0,
    keys: Array(ISLANDS + 1).fill(false), medals: Array(ISLANDS + 1).fill(0), stars: z(), best: z(),
    quiz: Array(ISLANDS + 1).fill(-1), checks: Array(ISLANDS + 1).fill(0),
    hats: [], perks: [], cards: Array(ISLANDS + 1).fill(false), lessons: Array(ISLANDS + 1).fill(false), playSec: 0, lessonSec: 0, created: Date.now(),
  };
}

let data: SaveData = load();
function load(): SaveData {
  try {
    const d = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (d && d.profiles) {
      for (const k of Object.keys(d.profiles)) d.profiles[k] = { ...blank(k), ...d.profiles[k] };
      return { craft: '#ff8a7a', assist: false, quality: -1, last: [], ...d };
    }
  } catch { /* fresh */ }
  return { profiles: {}, last: [], craft: '#ff8a7a', assist: false, quality: -1 };
}
export function save() { try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* full */ } }
export function saveData() { return data; }
export function profile(name: string): Profile {
  const n = name.trim() || 'שחקן';
  if (!data.profiles[n]) { data.profiles[n] = blank(n); save(); }
  return data.profiles[n];
}
export function profileNames(): string[] { return Object.keys(data.profiles).sort((a, b) => (data.profiles[b].playSec - data.profiles[a].playSec)); }
export function resetAll() { data = { profiles: {}, last: [], craft: '#ff8a7a', assist: false, quality: -1 }; save(); }
/** Test hook: give a profile every key up to island n. */
export function grantKeys(p: Profile, n: number) { for (let i = 1; i <= n; i++) { p.keys[i] = true; p.medals[i] = Math.max(p.medals[i], 1); p.quiz[i] = Math.max(p.quiz[i], 80); p.lessons[i] = true; } save(); }
