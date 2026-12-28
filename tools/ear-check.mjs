// Real audio, end to end: every practice recording -> speech recognition -> claims -> verdict, compared with the script.
import { readFileSync } from 'node:fs'; import { hear } from '../engine/hear.js'; import { judge } from '../engine/pakka.js';
const at = (f) => new URL('../' + f, import.meta.url), json = (f) => JSON.parse(readFileSync(at(f)));
const S = Object.fromEntries(json('papers/samples.json').map((s) => [s.id, s.facts])); let ok = 0, all = 0, ms = 0;
const run = (t, f) => hear(t, f.document_type).map((c) => { const j = judge(c, f); return `${j.intent}:${j.verdict}`; }).join(' ');
for (const [id, p] of Object.entries(json('voice/pitches.json'))) if (!process.argv[2] || process.argv.slice(2).includes(id)) for (const [i, line] of p.lines.entries()) {
  const t0 = Date.now(), r = await fetch(`http://localhost:4340/api/hear?lang=${p.lang ?? 'en'}`, { method: 'POST', headers: { 'content-type': 'audio/mpeg' }, body: readFileSync(at(`app/voice/${id}-${i}.mp3`)) }), { text, error } = await r.json(); ms += Date.now() - t0; all++;
  const f = S[p.paper ?? id], want = run(line, f), got = run(text ?? '', f); if (want === got) ok++; else console.log(`${id} ${i}: heard "${text ?? error}" -> ${got || 'nothing'}, script "${line}" -> ${want || 'nothing'}`);
}
console.log(`${ok}/${all} lines judged the same from real audio, ${Math.round(ms / all)} ms a line`);
