// Downloads the full Livsmedelsverket food list ({nummer, namn}) into public/data/slv-foods.json.
// Data: Livsmedelsverkets livsmedelsdatabas, CC BY 4.0.
import { writeFile, mkdir } from 'node:fs/promises';
const BASE = 'https://dataportal.livsmedelsverket.se/livsmedel/api/v1/livsmedel';
const UA = 'Activolog/1.0 (personal tracker)';
const LIMIT = 500;
const foods = [];
let offset = 0, total = Infinity;
while (offset < total) {
  const res = await fetch(`${BASE}?offset=${offset}&limit=${LIMIT}&sprak=1`, { headers: { 'User-Agent': UA, Accept: 'application/json' } });
  if (!res.ok) throw new Error(`SLV ${res.status} at offset ${offset}`);
  const json = await res.json();
  total = json._meta.totalRecords;
  for (const f of json.livsmedel) foods.push({ nummer: f.nummer, namn: f.namn });
  offset += LIMIT;
  console.log(`hämtat ${foods.length}/${total}`);
}
await mkdir('public/data', { recursive: true });
await writeFile('public/data/slv-foods.json', JSON.stringify({ fetchedAt: new Date().toISOString(), source: 'Livsmedelsverket (CC BY 4.0)', foods }));
console.log(`klart: ${foods.length} livsmedel`);
