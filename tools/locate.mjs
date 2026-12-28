// Builds the app's sample file: what Patram read, plus where each value sits on the page.
import { readFileSync, writeFileSync } from 'node:fs';
import { locate } from './ocr.mjs';
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const truth = read('papers/truth.json'), facts = read('papers/patram.json');
const out = await Promise.all(truth.map(async (t, i) => ({ id: t.id, who: t.who, facts: facts[i], boxes: await locate(t.id, facts[i]) })));
writeFileSync('papers/samples.json', JSON.stringify(out, null, 1));
for (const s of out) console.log(s.id, Object.keys(s.boxes).length, 'values placed');
