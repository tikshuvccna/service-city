// Lists the GLB models in public/assets/models into manifest.json (run before dev/build).
import { readdirSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
const dir = new URL('../public/assets/models/', import.meta.url);
if (!existsSync(dir)) mkdirSync(dir, { recursive: true });
const list = readdirSync(dir).filter((f) => f.endsWith('.glb')).map((f) => f.slice(0, -4)).sort();
writeFileSync(new URL('manifest.json', dir), JSON.stringify(list));
console.log('models:', list.length);
