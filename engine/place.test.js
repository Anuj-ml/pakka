import test from 'node:test'; import assert from 'node:assert'; import { readFileSync } from 'node:fs';
import { num } from './truth.js';
const read = (p) => JSON.parse(readFileSync(new URL('../papers/' + p, import.meta.url))), samples = read('samples.json'), words = read('words.json');
const at = (id, [x, y, w, h]) => words[id].filter((o) => o.x / 1000 >= x - .001 && (o.x + o.w) / 1000 <= x + w + .001 && o.y / 1414 >= y - .001 && (o.y + o.h) / 1414 <= y + h + .001).map((o) => o.t).join(' ');
test('the pen circles the printed value, not another number that looks like it', () => {
  for (const s of samples) for (const [k, box] of Object.entries(s.boxes)) if (!k.includes('.') && !k.endsWith('_date')) { const t = at(s.id, box); assert.equal(num(t.replace(/[^\d,./%]/g, '')), num(s.facts[k]), `${s.id} ${k}`); assert.equal(/percent|rate/.test(k), t.includes('%'), `${s.id} ${k} circles "${t}"`); }
});
