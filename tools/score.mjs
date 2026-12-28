// npm run eval: scores Patram's saved reading of 40 papers it had never been tuned on, against OCR with patterns.
import { readFileSync, writeFileSync } from 'node:fs';
import { seeThrough, num } from '../engine/truth.js';
import { baseline } from './ocr.mjs';

const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
const file = process.argv.slice(2).find((a) => a.endsWith('.json')); // another reading, e.g. one precision from the GPU notebook
const truth = read('test/truth.json');
const readers = { 'Patram 1.5': read(file ?? 'test/patram.json'), 'OCR + patterns': await baseline(truth.map((t) => t.id)) };

// A fact is its number, or its date or name as text. Zero and "not printed" are the same thing on these papers.
const norm = (v) => (v == null || /^(no limit|none|nil|)$/i.test(String(v).trim()) ? null : /\/|[a-z]{4}/i.test(String(v)) && !/₹|%|month|day|year|p\.a/i.test(String(v)) ? String(v).toLowerCase().trim() : num(v) || null);
const flat = (o, at = '') => Object.entries(o ?? {}).flatMap(([k, v]) => (Array.isArray(v) ? v.flatMap((x, i) => flat(x, `${at}${k}.${i}.`)) : [[at + k, k === 'document_type' ? v : norm(v)]]));

const table = {}, misses = {}, fields = {};
for (const [name, got] of Object.entries(readers)) {
  if (got.length !== truth.length) throw new Error(`${name}: ${got.length} papers, expected ${truth.length}`);
  let facts = 0, right = 0, wrong = 0, blank = 0, made = 0, want = 0, found = 0, hit = 0, head = 0, exact = 0;
  misses[name] = [];
  truth.forEach((t, i) => {
    const a = Object.fromEntries(flat(t.facts)), b = Object.fromEntries(flat(got[i]));
    for (const [k, v] of Object.entries(a)) {
      const g = b[k] ?? null;
      if (v == null) { if (g != null) { made++; misses[name].push([t.id, k, v, g]); } continue; }
      facts++;
      const f = (fields[`${t.facts.document_type}.${k.replace(/\.\d+\./, '[].')}`] ??= {}); const c = (f[name] ??= [0, 0]); c[0] += g === v; c[1]++;
      if (g === v) right++; else { g == null ? blank++ : wrong++; misses[name].push([t.id, k, v, g]); }
    }
    const x = seeThrough(t.facts), y = seeThrough(got[i]);
    const p = x.traps.map((z) => z.code + z.keys[0]), q = y?.traps.map((z) => z.code + z.keys[0]) ?? [];
    want += p.length; found += q.length; hit += q.filter((c) => p.includes(c)).length;
    head++; if (y?.truth && x.truth && Math.abs(y.truth.value - x.truth.value) <= Math.abs(x.truth.value) * .001) exact++;
  });
  const pc = (a, b) => (b ? +(100 * a / b).toFixed(1) : 0);
  table[name] = { papers: truth.length, facts, 'facts right %': pc(right, facts), wrong, blank, 'made up': made, 'traps caught %': pc(hit, want), 'alarms that were true %': pc(hit, found), 'real number exact': `${exact}/${head}` };
}
console.table(table);
const perField = Object.fromEntries(Object.entries(fields).map(([k, f]) => [k, Object.fromEntries(Object.entries(f).map(([n, [r, all]]) => [n, `${r}/${all}`]))]));
console.table(perField);
if (!file) writeFileSync('results/score.json', JSON.stringify({ table, perField, misses }, null, 1));
if (process.argv.includes('-v')) console.log(misses['Patram 1.5']);
