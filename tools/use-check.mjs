// The three journeys, in a real browser: pitch | mic | photo | pdf. "photo" and "pdf" use a stand-in for the Patram server that returns
// Patram's own saved reading of that page, so it checks our plumbing, not Patram.
import { readFileSync } from 'node:fs'; import { createServer } from 'node:http'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
import { browser } from './cdp.mjs';
const [what, wav] = process.argv.slice(2), wait = (s) => new Promise((r) => setTimeout(r, s * 1000)), root = fileURLToPath(new URL('..', import.meta.url));
let port = 4340, kids = [];
if (what === 'photo' || what === 'pdf') { port = 4350; const facts = JSON.parse(readFileSync(root + 'papers/patram.json'))[0]; let asked;
  const fake = createServer(async (q, s) => { let b = ''; for await (const c of q) b += c; asked = JSON.parse(b); await wait(1); s.setHeader('content-type', 'application/json'); s.end(JSON.stringify({ choices: [{ message: { content: '```json\n' + JSON.stringify({ pages: [facts] }) + '\n```' } }] })); }).listen(4351, '127.0.0.1');
  kids.push({ kill: () => { console.log('Patram server was asked with', asked?.messages[0].content.map((c) => c.type).join(' + ')); fake.close(); } }, spawn(process.execPath, ['serve.mjs'], { cwd: root, env: { ...process.env, PORT: port, PATRAM_URL: 'http://127.0.0.1:4351' } })); await wait(1); }
const b = await browser({ width: 1440, height: 810, flags: ['--autoplay-policy=no-user-gesture-required', '--mute-audio', '--use-fake-ui-for-media-stream', ...(wav ? ['--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}%noloop`] : [])] }), bad = [];
b.on('Runtime.exceptionThrown', (e) => bad.push(e.exceptionDetails.exception?.description ?? e.exceptionDetails.text));
const state = () => b.run("JSON.stringify({at:location.hash,cards:[...document.querySelectorAll('.lines li[data-i]')].map(x=>x.querySelector('.q').innerText+': '+x.dataset.verdict),h1:document.querySelector('h1')?.innerText,toast:document.querySelector('#toast').textContent})").then(JSON.parse);
const until = async (ok, max) => { let s; for (let i = 0; i < max * 2; i++) { s = await state(); if (ok(s)) return s; await wait(.5); } console.log('gave up', s); process.exitCode = 1; return s; };
await b.open(`http://localhost:${port}/app/#/`);
if (what === 'pitch') { await b.run("location.hash='#/room/loan'"); await wait(.5); await b.run("document.querySelector('.go').click()"); await until((x) => x.cards.length >= 7, 80); await b.run("document.querySelector('.done').click()"); const s = await until((x) => x.at === '#/sheet', 5); console.log('pitch ended on', s.at, '|', s.h1); }
if (what === 'mic') { await b.run("location.hash='#/room/loan-b'"); await wait(.5); await b.run("document.querySelector('.go').click()"); const s = await until((x) => x.cards.length >= 4, 50); console.log(s.cards.join('\n'), s.toast); }
if (what === 'photo' || what === 'pdf') { await b.run("location.hash='#/mine'"); await wait(.4); await b.run(`(async()=>{const f=await(await fetch('../papers/${what === 'pdf' ? 'upload-1.pdf' : 'loan.jpg'}')).blob();const d=new DataTransfer();d.items.add(new File([f],'p.${what === 'pdf' ? 'pdf' : 'jpg'}',{type:'${what === 'pdf' ? 'application/pdf' : 'image/jpeg'}'}));const i=document.querySelector('.drop input');i.files=d.files;i.dispatchEvent(new Event('change'))})()`);
  await until((x) => x.at === '#/room/mine', 15); await b.run("{const f=document.querySelector('.type');f.t.value='Koi charge nahi lagega';f.requestSubmit()};1"); const s = await until((x) => x.cards.length, 5); console.log(what, '->', s.at, s.cards); }
await b.close(); kids.forEach((k) => k.kill()); if (bad.length) { console.log(bad); process.exitCode = 1; } process.exit();
