import { seeThrough, inr, asFacts } from '../engine/truth.js';
import { hear } from '../engine/hear.js';
import { judge, toWrite } from '../engine/pakka.js';
import { PROMPT } from '../engine/prompt.js';
import { listen, wave, thud } from './sound.js';

const $ = (s, at = document) => at.querySelector(s), $$ = (s, at = document) => [...at.querySelectorAll(s)];
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const toast = (t) => { $('#toast').textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => { $('#toast').textContent = ''; }, 4000); };
const get = async (u) => (await fetch(u)).json();
async function call(path, init) {
  let r; try { r = await fetch(path, init); } catch { throw new Error('The Pakka server is not running.'); }
  const v = await r.json(); if (!r.ok) throw new Error(v.error); return v;
}

/* On the Hugging Face Space, Patram sits behind Gradio's queue: ask for a ticket, then wait for the answer. */
async function onSpace(blob) {
  const image = await new Promise((ok) => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(blob); });
  const { event_id } = await call('/gradio_api/call/read', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: [image] }) });
  const done = (await (await fetch(`/gradio_api/call/read/${event_id}`)).text()).match(/event: complete\ndata: (.*)/);
  if (!done) throw new Error('The free GPU is busy or used up for today. Try again later.');
  const { text = '', error } = JSON.parse(done[1])[0]; if (error) throw new Error(error);
  let v; try { v = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch { v = null; }
  const facts = asFacts(v); if (!facts) throw new Error('Patram could not make sense of this page. Try a flatter, brighter photo.');
  return { facts };
}

const [samples, pitches, status] = await Promise.all([get('../papers/samples.json'), get('../voice/pitches.json'), call('/api/status').catch(() => ({}))]);
const papers = new Map(samples.map((s) => [s.id, { ...s, src: `../papers/hd/${s.id}.jpg` }]));
let hi = false, run = 0, stop = () => {};
const go = (h) => { location.hash = h; };

const WORD = { pakka: ['Pakka', 'पक्का'], half: ['Half true', 'आधा सच'], no: ['Not pakka', 'पक्का नहीं'], silent: ['Not written', 'लिखा नहीं है'] };
const neat = (q) => { const t = q.replace(/^(and|so|but)\s+/i, '').replace(/[.,।]$/, ''); return t[0].toUpperCase() + t.slice(1); };
const word = (v) => WORD[v][+hi], paperSays = (c) => (hi && c.paperHi) || c.paper, askIt = (c) => c.ask?.[+hi];
const check = (text, facts) => hear(text, facts.document_type).map((c) => judge(c, facts));

/* ---------- a pen ---------- */
const jit = (n) => { const x = Math.sin(n * 127.1) * 43758.5; return x - Math.floor(x) - .5; };
/** Hand-drawn mark round a printed figure, or under a long line. Box is in page fractions, drawing in 1000 x 1414. */
function pen([x, y, w, h], seed = 1) {
  x *= 1000; w *= 1000; y *= 1414; h *= 1414; const pts = [];
  if (w > 420) { for (let i = 0; i <= 12; i++) pts.push([x - 6 + (w + 12) * i / 12, y + h + 5 + jit(seed + i) * 4]); for (let i = 12; i >= 3; i--) pts.push([x + w * i / 12, y + h + 11 + jit(seed + i * 3) * 4]); }
  else { const rx = w / 2 + 13, ry = h / 2 + 11, cx = x + w / 2, cy = y + h / 2; for (let i = 0; i <= 44; i++) { const a = -2.3 + i / 44 * 7.2, k = 1 + .05 * Math.sin(a * 2 + seed) + .1 * i / 44; pts.push([cx + Math.cos(a) * rx * k + jit(seed + i) * 1.5, cy + Math.sin(a) * ry * k + jit(seed + i * 7) * 1.5]); } }
  return `<path pathLength="1" d="M${pts.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}"/>`;
}
const marked = (boxes) => `<svg class="pen" viewBox="0 0 1000 1414" aria-hidden="true">${boxes.map((b, i) => pen(b, i + 2)).join('')}</svg>`;
const stamp = (v) => `<span class="stamp">${word(v)}</span>`;

/* ---------- home ---------- */
const DESK = [['loan', 'sells a loan', 'लोन बेचता है'], ['insurance', 'sells health insurance', 'बीमा बेचती है'], ['job', 'offers a job', 'नौकरी देता है'], ['hospital', 'hands over a hospital bill', 'अस्पताल का बिल देती है']];
const WHO_HI = { Rohit: 'रोहित', Kavita: 'कविता', Vikram: 'विक्रम', Meera: 'मीरा' }, who = (n) => (hi ? WHO_HI[n] ?? n : n);
function home() {
  const loan = papers.get('loan'), r = seeThrough(loan.facts), cut = check('No charges', loan.facts)[0].cost, start = hi ? 'loan-hi' : 'loan', rate = loan.boxes.interest_rate, fee = loan.boxes.other_charges;
  $('#view').innerHTML = `<section class="home"><div class="lead"><h1>${hi ? 'जो बोला गया, क्या वो कागज़ पर लिखा है?' : 'Is what they’re saying actually in the paper?'}</h1>
      <p>${hi ? 'लोन, बीमा या नौकरी का कागज़ साइन करने से पहले फ़ोन मेज़ पर रख दीजिए। Pakka सामने वाले की बात सुनता है और हर वादा उसी कागज़ में ढूँढता है।' : 'Before you sign for a loan, a policy or a job, leave your phone on the table. Pakka listens to the person selling it and looks up each promise in the paper you were given.'}</p>
      <p class="acts"><a class="btn first" href="#/room/${start}">${hi ? 'एक लोन एजेंट को सुनिए' : 'Listen to a loan agent'}</a><a class="btn" href="#/mine">${hi ? 'अपना कागज़ जाँचिए' : 'Use your own paper'}</a></p></div>
    <a class="exhibit" href="#/room/${start}" tabindex="-1" aria-hidden="true"><img src="${loan.src}" alt="">${marked(['interest_rate', 'processing_fee', 'insurance_premium', 'other_charges'].map((k) => loan.boxes[k]))}
      <span class="hand" style="left:${(rate[0] + rate[2]) * 100 + 7}%;top:${rate[1] * 100 - 1.6}%">${hi ? `असल में<br>${Math.round(r.apr)}% पड़ेगा` : `works out<br>to ${Math.round(r.apr)}%`}</span><span class="hand" style="left:9%;top:${fee[1] * 100 - 13.6}%">${hi ? `${inr(cut)} पहले ही कट गए` : `${inr(cut)} cut first`}</span></a></section>
    <section class="practice"><h2>${hi ? 'पहले अभ्यास कर लीजिए' : 'Try it on someone first'}</h2><p>${hi ? 'ये चारों लोग, कंपनियाँ और कागज़ काल्पनिक हैं। कागज़ Patram 1.5 ने पढ़े हैं।' : 'These four people, their companies and their papers are made up. Patram 1.5 read the papers.'}</p>
      <ul>${DESK.map(([id, en, h]) => `<li><a href="#/room/${id === 'loan' ? start : id}"><img src="${papers.get(id).src}" alt=""><span>${who(pitches[id].who)} ${hi ? h : en}</span></a></li>`).join('')}</ul></section>`;
}

/* ---------- the desk: the paper on one side, the notepad on the other ---------- */
let last = null; // the conversation just heard, for the promise sheet
function room(id) {
  const pitch = pitches[id], paper = papers.get(pitch?.paper ?? id);
  if (!paper) return go('#/');
  const me = run, facts = paper.facts, seen = seeThrough(facts), cards = [], alive = () => me === run, live = !pitch;
  last = { paper, cards, seen, back: id };
  const START = pitch ? (hi ? 'सुनिए' : 'Play') : (hi ? 'सुनना शुरू करें' : 'Start listening'), STOPPED = pitch ? (hi ? 'रोकिए' : 'Pause') : (hi ? 'बंद करें' : 'Stop listening');
  $('#view').innerHTML = `<section class="room">
    <div class="desk"><div class="cam"><div class="sheet"><img src="${paper.src}" alt="${esc(seen.title)} from ${esc(paper.who)}"><div class="marks"></div></div></div><div class="slip" aria-hidden="true"></div></div>
    <div class="pad"><header>${pitch ? `<b>${esc(who(pitch.who))}</b>, ${esc(pitch.role)}` : esc(seen.title)}</header>
      <ol class="lines" aria-live="polite"><li class="chat"><p class="q">${pitch ? (hi ? 'चलाइए, फिर देखिए क्या-क्या बोला गया।' : `Press play. What ${esc(pitch.who)} says gets written here.`) : (hi ? 'जो वो बोलेंगे, यहाँ लिखा जाएगा।' : 'What they say gets written here.')}</p></li></ol></div>
    <div class="bar"><button class="go btn first">${START}</button><canvas class="wave" width="240" height="80" aria-hidden="true"></canvas>
      <form class="type"><input name="t" autocomplete="off" maxlength="400" aria-label="${hi ? 'उन्होंने क्या कहा' : 'What they said'}" placeholder="${hi ? 'या लिखिए उन्होंने क्या कहा' : 'or type what they said'}"><button class="btn">${hi ? 'जाँचिए' : 'Check'}</button></form>
      <button class="done btn" hidden>${hi ? 'लिखित में माँगिए' : 'Get it in writing'}</button></div>
    ${live ? `<p class="where">${esc(status.ear ? `Turned into text by ${status.ear}.` : canBrowserHear() ? 'Turned into text by your browser’s speech service.' : 'This browser cannot listen, so type what they say.')} ${hi ? 'आवाज़ सेव नहीं होती। सामने वाले को बता दीजिए।' : 'The sound is not kept. Tell them it is on.'}</p>` : ''}</section>`;
  const sheet = $('.sheet'), cam = $('.cam'), marks = $('.marks'), slip = $('.slip'), lines = $('.lines'), goBtn = $('.go'), W = () => sheet.offsetWidth, H = () => sheet.offsetHeight;

  /* move the paper so the line that matters is in view, and circle it */
  function look(c) {
    const boxes = (c?.keys ?? []).map((k) => paper.boxes?.[k]).filter(Boolean), d = $('.desk'); $('.room').dataset.v = c?.verdict ?? '';
    marks.innerHTML = boxes.length ? marked(boxes) : ''; slip.className = 'slip'; if (!boxes.length) { cam.style.transform = ''; return; }
    const x0 = Math.min(...boxes.map((b) => b[0])), y0 = Math.min(...boxes.map((b) => b[1])), x1 = Math.max(...boxes.map((b) => b[0] + b[2])), y1 = Math.max(...boxes.map((b) => b[1] + b[3]));
    const k = Math.min(1.7, Math.max(1.12, Math.min(d.clientWidth * .84 / ((x1 - x0) * W() + 40), d.clientHeight * .42 / ((y1 - y0) * H() + 30)))), spare = Math.max(0, (W() * k - d.clientWidth * .94) / 2);
    cam.style.transform = `translate(${Math.max(-spare, Math.min(spare, (.5 - (x0 + x1) / 2) * W() * k))}px,${(.5 - (y0 + y1) / 2) * H() * k - d.clientHeight * .07}px) scale(${k}) rotate(-.6deg)`;
    // a photocopy of the line itself, large enough to read
    const [, y, , h] = boxes[0], many = boxes.filter((b) => Math.abs(b[1] - y) < h * .6), l = Math.min(...many.map((b) => b[0])), r = Math.max(...many.map((b) => b[0] + b[2])), top = Math.min(...many.map((b) => b[1])), bot = Math.max(...many.map((b) => b[1] + b[3]));
    const sw = slip.clientWidth, px = Math.min(sw / Math.min(1, Math.max(.5, r - l + .12)), 46 / h / 1.414), left = Math.min(1 - sw / px, Math.max(0, (l + r) / 2 - sw / px / 2)), ph = px * 1.414, tall = Math.min(150, (bot - top) * ph + 38);
    slip.style.height = tall + 'px'; slip.innerHTML = `<div style="width:${px}px;height:${ph}px;left:${-left * px}px;top:${tall / 2 - (top + bot) / 2 * ph}px"><img src="${paper.src}" alt="">${marked(many)}</div>`; void slip.offsetWidth; if (h * H() * k < 24) slip.classList.add('out');
  }

  const bottom = () => lines.scrollTo({ top: lines.scrollHeight, behavior: calm ? 'auto' : 'smooth' });
  const add = (html, cls) => { if (!cards.length && !$('.lines [data-heard]')) lines.innerHTML = ''; const li = document.createElement('li'); li.className = cls; li.dataset.heard = 1; li.innerHTML = `<p class="q">${html}</p>`; lines.append(li); bottom(); return li; };
  const latest = (li) => { $$('.latest', lines).forEach((x) => x.classList.remove('latest')); li?.classList.add('latest'); };
  function show(c, li) {
    li.className = `v-${c.verdict}`; li.dataset.i = cards.length - 1; li.dataset.verdict = c.verdict; li.style.setProperty('--turn', `${(jit(cards.length * 3) * 9).toFixed(1)}deg`);
    li.insertAdjacentHTML('beforeend', `<div class="res"><button class="back" aria-label="${hi ? 'कागज़ पर दिखाइए' : 'Show this on the paper'}">${stamp(c.verdict)}</button><p>${esc(paperSays(c))}</p>${c.ask ? `<p class="ask"><span lang="${hi ? 'hi' : 'en'}">${esc(askIt(c))}</span> <button class="say">${hi ? 'मेरी तरफ़ से पूछो' : 'Ask for me'}</button></p>` : ''}</div>`);
    latest(li); look(c); thud(c.verdict); navigator.vibrate?.(c.verdict === 'pakka' ? 30 : [60, 40, 120]); bottom(); $('.done').hidden = false;
  }

  /* one utterance in, verdicts out. Everything spoken, typed or played goes through here. */
  let line = Promise.resolve();
  const take = (text, pace = 1800, spoken) => (line = line.then(async () => {
    if (!alive() || !text.trim()) return;
    let found = check(text, facts);
    if (status.brain && live) try { const { claims } = await call('/api/claims', { method: 'POST', body: JSON.stringify({ text, kind: facts.document_type }) }); for (const c of claims) if (!found.some((f) => f.intent === c.intent || f.quote.includes(c.quote) || c.quote.includes(f.quote))) found.push(judge(c, facts)); } catch { /* the rules already answered */ }
    if (!alive()) return;
    let li = spoken ?? add(esc(text), '');
    if (!found.length) { li.className = 'chat'; return; }
    for (const [n, c] of found.entries()) { if (n) li = add(esc(c.quote), ''); else if (found.length > 1) $('.q', li).textContent = c.quote; cards.push(c); show(c, li); await sleep(pace); if (!alive()) return; }
  }));

  /* a practice pitch */
  const audio = new Audio(); let playing = false, i = 0;
  async function play() {
    playing = true; goBtn.textContent = STOPPED;
    const meter = wave(audio, $('.wave'));
    for (; i < pitch.lines.length && playing && alive(); i++) {
      const text = pitch.lines[i], words = text.split(' '), li = add(words.map((w) => `<i>${esc(w)}</i>`).join(' '), 'speaking'), spans = $$('i', li);
      audio.src = `voice/${id}-${i}.mp3`;
      await new Promise((ok) => { audio.onended = audio.onerror = audio.onpause = ok; const tick = () => { if (!alive()) { audio.pause(); return ok(); } const n = audio.duration ? Math.ceil(words.length * audio.currentTime / (audio.duration * .92)) : 0; spans.forEach((s, k) => s.classList.toggle('on', k < n)); if (!audio.ended && !audio.paused || !audio.currentTime) requestAnimationFrame(tick); }; audio.play().then(tick, ok); });
      if (!playing || !alive()) { if (!audio.ended) li.remove(); return meter(); }
      li.className = ''; $('.q', li).textContent = text;
      await take(text, 2600, li); await sleep(300);
    }
    meter(); playing = false; goBtn.textContent = START;
    if (alive() && i >= pitch.lines.length) { i = 0; $('.done').classList.add('first'); goBtn.classList.remove('first'); }
  }
  /* the real thing */
  let ears = null;
  async function hearThem() {
    if (ears) { ears(); ears = null; goBtn.textContent = START; goBtn.classList.remove('on'); return; }
    let ghost; const settle = () => { ghost?.remove(); ghost = null; };
    try { ears = await listen({ server: !!status.ear, lang: hi ? 'hi' : 'en', canvas: $('.wave'), interim: (t) => { ghost ??= add('', 'chat'); $('.q', ghost).textContent = t; bottom(); }, heard: (t) => { settle(); take(t); }, fail: toast }); goBtn.textContent = STOPPED; goBtn.classList.add('on'); } catch (e) { toast(e.message); }
  }
  const halt = () => { playing = false; audio.pause(); goBtn.textContent = START; };
  goBtn.onclick = () => { if (live) return hearThem(); if (playing) return halt(); if (i === 0) { cards.length = 0; lines.innerHTML = ''; look(); $('.done').hidden = true; } play(); };
  $('.type').onsubmit = (e) => { e.preventDefault(); const t = e.target.t.value.trim(); if (!t) return; e.target.reset(); if (playing) halt(); take(t); };
  lines.addEventListener('click', (e) => { const li = e.target.closest('li[data-i]'); if (!li) return; if (e.target.closest('.say')) return speak(askIt(cards[li.dataset.i])); if (playing) halt(); latest(li); look(cards[li.dataset.i]); });
  $('.done').onclick = () => go('#/sheet');
  stop = () => { audio.pause(); ears?.(); };
}
const canBrowserHear = () => 'webkitSpeechRecognition' in window || 'SpeechRecognition' in window;
function speak(text) {
  const u = new SpeechSynthesisUtterance(text), code = hi ? 'hi' : 'en', v = speechSynthesis.getVoices(), voice = v.find((x) => x.lang.startsWith(code + '-IN')) ?? v.find((x) => x.lang.startsWith(code));
  if (hi && !voice) return toast('इस ब्राउज़र में हिंदी आवाज़ नहीं है।');
  if (voice) u.voice = voice; u.lang = code + '-IN'; speechSynthesis.cancel(); speechSynthesis.speak(u);
}

/* ---------- the promise sheet ---------- */
function sheet() {
  if (!last?.cards.length) return go('#/');
  const { paper, seen } = last, cards = [...new Map(last.cards.map((c) => [c.intent === 'other' ? c.quote : c.intent, c])).values()], open = toWrite(cards).length, ok = cards.length - open;
  const show = (x) => (x.unit === '%' ? `${Math.round(x.value * 10) / 10}%` : inr(x.value));
  $('#view').innerHTML = `<section class="after"><div class="sum"><h1>${hi ? `${cards.length} वादों में से ${ok} कागज़ से मेल खाते हैं` : `${ok || 'None'} of the ${cards.length} promises ${ok === 1 ? 'matches' : 'match'} the paper`}</h1>
      ${seen.truth && seen.claim && seen.hidden > 0 ? `<p>${esc(seen.claim.label)} <b>${show(seen.claim)}</b>${seen.claim.per ? ' ' + seen.claim.per : ''}. ${esc(seen.truth.label)} <b>${show(seen.truth)}</b>${seen.truth.per ? ' ' + seen.truth.per : ''}.</p>` : ''}
      <p>${hi ? 'यह पन्ना सामने रखिए। जो सच है, उस पर वो साइन कर दें।' : 'Put this page in front of them. If they meant it, they can sign it.'}</p>
      <p class="acts"><button class="btn first" id="print">${hi ? 'प्रिंट' : 'Print'}</button><button class="btn" id="copy">${hi ? 'कॉपी' : 'Copy the text'}</button><a class="btn" href="#/room/${last.back}">${hi ? 'वापस' : 'Back to the desk'}</a></p></div>
    <article class="deed"><h2>${hi ? 'मुझे ये बातें बताई गईं' : 'What I was told'}</h2><p>${esc(seen.title)}, ${esc(paper.who)}, ${new Date().toLocaleDateString('en-IN')}</p>
      <table><thead><tr><th>${hi ? 'उन्होंने कहा' : 'They said'}</th><th>${hi ? 'कागज़ पर' : 'The paper'}</th><th>${hi ? 'साइन' : 'Initials'}</th></tr></thead><tbody>${cards.map((c) => `<tr class="v-${c.verdict}"><td class="hand">${esc(neat(c.quote))}</td><td><b>${word(c.verdict)}.</b> ${esc(paperSays(c))}${c.ask ? `<br><span lang="${hi ? 'hi' : 'en'}">${esc(askIt(c))}</span>` : ''}</td><td></td></tr>`).join('')}</tbody></table>
      <footer><span>${hi ? 'बताने वाले का नाम और साइन' : 'Name and signature of the person who said this'}</span><span>${hi ? 'तारीख़' : 'Date'}</span></footer></article></section>`;
  $('#print').onclick = () => print();
  $('#copy').onclick = () => navigator.clipboard.writeText([$('.deed h2').innerText, $('.deed>p').innerText, ...$$('.deed tbody tr').map((r) => `${r.cells[0].innerText}\n${r.cells[1].innerText}`)].join('\n\n')).then(() => toast(hi ? 'कॉपी हो गया' : 'Copied'), () => toast('Could not copy.'));
}

/* ---------- your own paper ---------- */
async function shrink(file) { // phones make huge photos; Patram needs about 1600 px
  const b = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => { throw new Error('That file is not a photo this browser can open.'); }), k = Math.min(1, 1800 / Math.max(b.width, b.height)), c = document.createElement('canvas');
  c.width = b.width * k; c.height = b.height * k; c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); return new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
}
async function openPdf(file) { // pdf.js is loaded only when someone hands us a PDF
  const lib = await import('./vendor/pdfjs/pdf.min.mjs'); lib.GlobalWorkerOptions.workerSrc = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
  return lib.getDocument({ data: await file.arrayBuffer(), standardFontDataUrl: new URL('./vendor/pdfjs/standard_fonts/', import.meta.url).href, isEvalSupported: false }).promise.catch((e) => { throw new Error(e.name === 'PasswordException' ? 'That PDF is locked with a password. Open it, save a copy without one, and try again.' : 'That PDF could not be opened.'); });
}
async function pdfPage(doc, n) {
  const page = await doc.getPage(n), v = page.getViewport({ scale: 1 }), view = page.getViewport({ scale: 1800 / Math.max(v.width, v.height) }), c = document.createElement('canvas');
  c.width = view.width; c.height = view.height; await page.render({ canvas: c, viewport: view }).promise; return new Promise((r) => c.toBlob(r, 'image/jpeg', .9));
}
function mine() {
  const me = run; let photo = null, turn = 0;
  $('#view').innerHTML = `<section class="mine"><div class="lead"><h1>${hi ? 'अपना कागज़ यहाँ रखिए' : 'Put your paper here'}</h1><p>${hi ? 'लोन, बीमा, नौकरी या अस्पताल के बिल का एक पन्ना: PDF या फ़ोटो। फ़ोटो लें तो कागज़ सीधा रखें, अच्छी रोशनी में।' : 'One page of a loan, policy, job offer or hospital bill, as a PDF or a photo. For a photo, lay it flat in good light.'}</p>
      <p id="note">${status.patram ? `Patram 1.5 reads it ${status.space ? 'right here; the picture is not saved' : 'on the server you connected'}. Cover ID and account numbers first.` : 'Patram 1.5 is not connected to this computer yet, so you will need to run the page through BharatGen’s website yourself. We show you how once your file is in.'}</p>
      <form class="hand-in" hidden><ol><li>Copy the instructions. <button type="button" class="btn" id="prompt">Copy</button></li><li>Run them with the same file in <a href="https://playground.bharatgen.com/vision/extract" target="_blank" rel="noopener noreferrer">BharatGen’s Playground</a>. It may use uploads for training, so cover names and numbers.</li><li><label for="json">Paste what it returns.</label><textarea id="json" required></textarea></li></ol><button class="btn first">Continue</button></form></div>
    <div class="give"><label class="drop"><input type="file" accept="application/pdf,image/*"><span>${hi ? 'PDF या फ़ोटो चुनिए' : 'Choose a PDF or a photo'}</span></label>
      <label class="btn first shoot">${hi ? 'कैमरे से फ़ोटो लीजिए' : 'Take a photo'}<input type="file" accept="image/*" capture="environment"></label>
      <label class="pages" hidden>${hi ? 'कौन सा पन्ना?' : 'Which page?'} <select></select></label></div></section>`;
  const open = (facts) => { if (!seeThrough(facts)) return toast('Pakka knows loans, insurance, job offers and hospital bills for now.'); papers.set('mine', { id: 'mine', who: 'your paper', facts, src: URL.createObjectURL(photo) }); go('#/room/mine'); };
  const use = async (make) => { const mineTurn = ++turn; let blob; try { blob = await make(); } catch (e) { return toast(e.message); } if (me !== run || mineTurn !== turn) return; photo = blob;
    $('.hand-in').hidden = true; const d = $('.drop'); d.classList.add('has'); d.style.setProperty('--img', `url(${URL.createObjectURL(photo)})`);
    if (!status.patram) { $('.hand-in').hidden = false; return; }
    d.classList.add('reading'); const note = $('#note'), before = note.textContent; note.textContent = 'Patram is reading the page.';
    try { const { facts } = status.space ? await onSpace(photo) : await call('/api/read', { method: 'POST', headers: { 'content-type': 'image/jpeg' }, body: photo }); if (me === run) open(facts); } catch (e) { toast(e.message); $('.hand-in').hidden = false; } note.textContent = before; d.classList.remove('reading'); };
  const pick = async (file) => { if (!file) return; const sel = $('.pages select'); $('.pages').hidden = true;
    if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) return use(() => shrink(file));
    let doc; try { doc = await openPdf(file); } catch (e) { return toast(e.message); } if (me !== run) return;
    sel.replaceChildren(...Array.from({ length: doc.numPages }, (_, i) => new Option(`${i + 1} / ${doc.numPages}`, i + 1))); $('.pages').hidden = doc.numPages < 2; sel.onchange = () => use(() => pdfPage(doc, +sel.value)); use(() => pdfPage(doc, 1)); };
  $$('.give input').forEach((i) => (i.onchange = () => { pick(i.files[0]); i.value = ''; }));
  $('.drop').ondragover = (e) => e.preventDefault(); $('.drop').ondrop = (e) => { e.preventDefault(); pick(e.dataTransfer.files[0]); };
  $('#prompt').onclick = () => navigator.clipboard.writeText(PROMPT).then(() => toast('Prompt copied'), () => toast('Could not copy.'));
  $('.hand-in').onsubmit = (e) => { e.preventDefault(); try { const v = JSON.parse($('.hand-in textarea').value.replace(/^\s*```(json)?|```\s*$/g, '')); open(asFacts(Array.isArray(v) ? v[0] : v) ?? {}); } catch { toast('That is not what Patram returns. Copy the whole result.'); } };
}

/* ---------- proof ---------- */
async function proof() {
  const me = run, [{ table }, talk] = await Promise.all([get('../results/score.json'), get('../results/talk.json')]); if (me !== run) return;
  const a = table['Patram 1.5'], b = table['OCR + patterns'];
  $('#view').innerHTML = `<section class="proof"><article class="deed"><h1>${hi ? 'यह कितनी बार सही होता है' : 'How often it is right'}</h1>
    <h2>Reading the paper</h2><p>${a.papers} papers it had not seen, ${a.facts} printed facts.</p><table><thead><tr><th></th><th>Patram 1.5</th><th>Ordinary OCR</th></tr></thead><tbody><tr><td>Read correctly</td><td>${a['facts right %']}%</td><td>${b['facts right %']}%</td></tr><tr><td>Read wrongly</td><td>${a.wrong}</td><td>${b.wrong}</td></tr><tr><td>Missed</td><td>${a.blank}</td><td>${b.blank}</td></tr></tbody></table>
    <h2>Judging the promises</h2><table><tbody><tr><td>${talk.promises} promises in English, Hindi and Hinglish, first attempt</td><td>${talk.first.right}% right</td></tr><tr><td>${talk.harmless} harmless lines, such as greetings and questions</td><td>${talk.false_alarms} wrongly flagged</td></tr></tbody></table>
    <h2>What we have not tested</h2><p>Real paperwork. We made these papers up, in eight layouts, and wrote the promises ourselves. A noisy branch office will also be harder than our recordings. After the first attempt we corrected the mistakes it showed us.</p></article></section>`;
}

/* ---------- routing ---------- */
function route() {
  const [, screen, id] = location.hash.split('/'); run++; stop(); stop = () => {}; speechSynthesis?.cancel(); scrollTo(0, 0);
  document.body.dataset.on = screen || 'home'; document.documentElement.lang = hi ? 'hi' : 'en'; $('#lang').textContent = hi ? 'English' : 'हिंदी'; $('#lang').lang = hi ? 'en' : 'hi'; $('#lang').ariaLabel = hi ? 'Switch to English' : 'Switch to Hindi';
  $$('nav a').forEach((a) => (a.hash === location.hash ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
  const [m, p] = $$('nav a'); m.textContent = hi ? 'मेरा कागज़' : 'Your own paper'; p.textContent = hi ? 'कितना सही है' : 'How accurate is it?';
  ({ room: () => room(id), sheet, mine, proof }[screen] ?? home)();
}
$('#lang').onclick = () => { hi = !hi; route(); };
addEventListener('hashchange', () => { route(); $('#view').focus({ preventScroll: true }); });
route();
