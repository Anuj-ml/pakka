// Ears and noises. Audio is turned into text piece by piece and never kept.
let ctx; const on = () => { ctx ??= new AudioContext(); ctx.resume(); return ctx; };
const wired = new WeakMap();

function draw(node, canvas) {
  const a = ctx.createAnalyser(); a.fftSize = 128; node.connect(a); const d = new Uint8Array(a.frequencyBinCount), g = canvas.getContext('2d'); let live = true;
  (function frame() { g.clearRect(0, 0, 240, 80); if (!live) return; a.getByteFrequencyData(d); g.fillStyle = '#fdfcf7'; for (let i = 0; i < 20; i++) { const h = Math.max(6, d[2 + i * 2] / 255 * 76); g.beginPath(); g.roundRect(i * 12 + 2, 40 - h / 2, 7, h, 4); g.fill(); } requestAnimationFrame(frame); })();
  return () => { live = false; a.disconnect(); };
}
export function wave(audio, canvas) { on(); let src = wired.get(audio); if (!src) { src = ctx.createMediaElementSource(audio); src.connect(ctx.destination); wired.set(audio, src); } return draw(src, canvas); }

/** The sound of a verdict: a clean chime when the paper agrees, a stamp when it does not. */
export function thud(verdict) {
  on(); const t = ctx.currentTime;
  const tone = (f, at, len, vol, to) => { const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.setValueAtTime(f, t + at); if (to) o.frequency.exponentialRampToValueAtTime(to, t + at + len); g.gain.setValueAtTime(vol, t + at); g.gain.exponentialRampToValueAtTime(.001, t + at + len); o.connect(g).connect(ctx.destination); o.start(t + at); o.stop(t + at + len); };
  if (verdict === 'pakka') { tone(660, 0, .25, .12); tone(990, .09, .4, .12); } else if (verdict === 'half') { tone(440, 0, .2, .14); tone(415, .14, .4, .14); } else { tone(150, 0, .45, .7, 38); tone(90, .02, .3, .3, 50); }
}

/** Starts listening. Returns a function that stops. */
export async function listen({ server, lang, canvas, interim, heard, fail }) {
  if (!server) {
    const R = window.SpeechRecognition ?? window.webkitSpeechRecognition; if (!R) throw new Error('This browser cannot listen. Type what they said instead.');
    const r = new R(); let live = true; r.lang = lang + '-IN'; r.continuous = true; r.interimResults = true;
    r.onresult = (e) => { let t = ''; for (let i = e.resultIndex; i < e.results.length; i++) e.results[i].isFinal ? heard(e.results[i][0].transcript) : (t += e.results[i][0].transcript); if (t) interim(t); };
    r.onerror = (e) => { const why = { 'not-allowed': 'Allow the microphone to let Pakka listen.', 'service-not-allowed': 'Allow the microphone to let Pakka listen.', network: 'The browser’s speech service is not reachable. Type what they said.' }[e.error]; if (why) { live = false; fail(why); } };
    r.onend = () => { if (live) r.start(); }; r.start(); return () => { live = false; r.stop(); };
  }
  const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => { throw new Error('Allow the microphone to let Pakka listen.'); });
  on(); const src = ctx.createMediaStreamSource(mic), undraw = draw(src, canvas), a = ctx.createAnalyser(), d = new Float32Array(a.fftSize = 1024); src.connect(a);
  let live = true, rec, spoke = 0, quiet = 0, began = 0, floor = .01;
  const cut = () => { const r = rec; rec = null; if (r?.state === 'recording') r.stop(); };
  const begin = () => {
    const parts = [], r = rec = new MediaRecorder(mic); r.useful = false; r.ondataavailable = (e) => parts.push(e.data);
    r.onstop = async () => {
      if (!r.useful) return;
      try { const res = await fetch(`/api/hear?lang=${lang}`, { method: 'POST', headers: { 'content-type': r.mimeType.split(';')[0] }, body: new Blob(parts) }), v = await res.json(); if (!res.ok) throw new Error(v.error); if (v.text?.trim()) heard(v.text.trim()); } catch (e) { fail(e.message); }
    };
    r.start(); began = performance.now(); spoke = 0; quiet = 0;
  };
  begin();
  const timer = setInterval(() => { // cut at pauses, so each sentence is checked as soon as it ends
    if (!live) return; a.getFloatTimeDomainData(d); const loud = Math.sqrt(d.reduce((s, x) => s + x * x, 0) / d.length);
    if (loud < floor * 2) floor = floor * .97 + Math.max(.002, loud) * .03;
    if (loud > floor * 3) { spoke += 50; quiet = 0; } else quiet += 50;
    if (spoke > 250 && rec) rec.useful = true;
    if ((spoke > 250 && quiet > 650) || performance.now() - began > 12000) { cut(); begin(); }
  }, 50);
  return () => { live = false; clearInterval(timer); cut(); undraw(); mic.getTracks().forEach((t) => t.stop()); };
}
