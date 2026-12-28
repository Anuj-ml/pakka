// Drives headless Edge over its debugging port. One browser for many pages, so rendering is quick.
import { spawn } from 'node:child_process';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const EDGE = ['C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe', '/usr/bin/microsoft-edge', '/usr/bin/chromium'].find(existsSync);

export async function browser({ width = 1000, height = 1414, flags = [] } = {}) {
  if (!EDGE) throw new Error('Microsoft Edge not found');
  const profile = mkdtempSync(join(tmpdir(), 'aarpaar-'));
  const child = spawn(EDGE, ['--headless=new', '--remote-debugging-port=0', '--no-first-run', '--hide-scrollbars', `--window-size=${width},${height}`, `--user-data-dir=${profile}`, ...flags, 'about:blank'], { stdio: ['ignore', 'ignore', 'pipe'] });
  const url = await new Promise((ok, no) => {
    let log = '';
    const timer = setTimeout(() => no(new Error('Edge did not start')), 20000);
    child.stderr.on('data', (d) => { log += d; const m = log.match(/ws:\/\/[^\s]+/); if (m) { clearTimeout(timer); ok(m[0]); } });
  });
  const targets = await (await fetch(`http://${new URL(url).host}/json`)).json();
  const ws = new WebSocket(targets.find((t) => t.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = no; });
  let id = 0; const waiting = new Map(), on = new Map();
  ws.onmessage = ({ data }) => {
    const m = JSON.parse(data);
    if (m.id) { const w = waiting.get(m.id); waiting.delete(m.id); m.error ? w.no(new Error(m.error.message)) : w.ok(m.result); }
    else on.get(m.method)?.(m.params);
  };
  const send = (method, params = {}) => new Promise((ok, no) => { waiting.set(++id, { ok, no }); ws.send(JSON.stringify({ id, method, params })); });
  await send('Page.enable'); await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
  return {
    send, on: (method, fn) => on.set(method, fn),
    async open(href) { const loaded = new Promise((ok) => on.set('Page.loadEventFired', ok)); await send('Page.navigate', { url: href }); await loaded; await this.run('document.fonts.ready.then(() => 1)'); },
    async html(markup) { const { frameTree } = await send('Page.getFrameTree'); await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html: markup }); await this.run('document.fonts.ready.then(() => Promise.all([...document.images].map((i) => i.decode().catch(() => 0)))).then(() => 1)'); },
    async run(expression) { const r = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text); return r.result.value; },
    async shot(format = 'jpeg', quality = 82) { const { data } = await send('Page.captureScreenshot', { format, ...(format === 'jpeg' ? { quality } : {}) }); return Buffer.from(data, 'base64'); },
    async pdf(w, h) { const { data } = await send('Page.printToPDF', { printBackground: true, paperWidth: w / 96, paperHeight: h / 96, marginTop: 0, marginBottom: 0, marginLeft: 0, marginRight: 0 }); return Buffer.from(data, 'base64'); },
    async close() { try { await send('Browser.close'); } catch {} child.kill(); await new Promise((r) => setTimeout(r, 400)); try { rmSync(profile, { recursive: true, force: true }); } catch {} },
  };
}
