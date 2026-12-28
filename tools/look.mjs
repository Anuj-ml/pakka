// Uses the running app like a person would and takes screenshots. node tools/look.mjs <out folder> [phone] [home|room|rest]
import { writeFileSync, mkdirSync } from 'node:fs';
import { browser } from './cdp.mjs';
const [out, size = 'desk', part = 'all'] = process.argv.slice(2), [width, height] = size === 'phone' ? [390, 844] : [1440, 810], APP = 'http://localhost:4340/app/';
mkdirSync(out, { recursive: true });
const b = await browser({ width, height }), wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), bad = [];
b.on('Runtime.exceptionThrown', (e) => bad.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text));
b.on('Runtime.consoleAPICalled', (e) => e.type === 'error' && bad.push(JSON.stringify(e.args.map((a) => a.value ?? a.description))));
const snap = async (n) => { writeFileSync(`${out}/${size}-${n}.jpg`, await b.shot('jpeg', 72)); const o = await b.run('document.documentElement.scrollWidth - innerWidth'); if (o > 0) bad.push(`${n}: ${o}px sideways`); };
const type = (t) => b.run(`{const f=document.querySelector('.type');f.t.value=${JSON.stringify(t)};f.requestSubmit()};1`);
const doing = (p) => part === 'all' || part === p;
await b.open(APP + '#/');
if (doing('home')) { await wait(1.2); await snap('home-1'); await wait(1.8); await snap('home-2'); await b.run('scrollTo(0,9999)'); await wait(.4); await snap('home-3'); await b.run("document.querySelector('#lang').click()"); await wait(3); await snap('home-hi'); }
if (doing('room')) {
  await b.run("location.hash='#/room/loan'"); await wait(1.4); await snap('room-start');
  await type('And there are no hidden charges, I promise.'); await wait(.38); await snap('room-flood'); await wait(1.8); await snap('room-no');
  await type('After six months I will reduce your rate myself.'); await wait(4); await snap('room-silent');
  await type('EMI is only 5,167 a month.'); await wait(4.2); await snap('room-pakka');
  await type('Interest is just twelve percent.'); await wait(4.2); await snap('room-half');
  await b.run("document.querySelector('.done').click()"); await wait(.7); await snap('sheet');
}
if (doing('rest')) {
  for (const [id, t] of [['insurance', 'Take any room you like, even private.'], ['job', 'That is fifty thousand a month in hand.'], ['hospital', 'Nothing is billed twice.'], ['loan-hi', 'कोई छुपा हुआ चार्ज नहीं है।']]) { if (id === 'loan-hi') await b.run("document.querySelector('#lang').click()"); await b.run(`location.hash='#/room/${id}'`); for (let n = 0; n < 40 && !(await b.run("!!document.querySelector('.type')")); n++) await wait(.1); await wait(.4); await type(t); await wait(2.6); await snap('room-' + id); }
  await b.run("document.querySelector('#lang').click()"); await b.run("location.hash='#/mine'"); await wait(.5); await snap('mine'); await b.run("location.hash='#/proof'"); await wait(.7); await snap('proof');
}
await b.close(); console.log(size, part, bad.length ? bad : 'no errors, no sideways scroll'); process.exit(bad.length ? 1 : 0);
