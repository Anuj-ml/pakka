// 1. Tesseract, the baseline we compare Patram against. 2. Finding where on a sample page a value Patram read is printed.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { num } from '../engine/truth.js';

const exe = ['C:/Program Files/Tesseract-OCR/tesseract.exe', '/usr/bin/tesseract'].find(existsSync) ?? 'tesseract';
const run = async (...a) => (await promisify(execFile)(exe, a, { maxBuffer: 1e8, env: { ...process.env, OMP_THREAD_LIMIT: '1' } })).stdout;
const read = (p) => JSON.parse(readFileSync(p, 'utf8'));
async function pool(list, size, fn) { const out = []; let i = 0; await Promise.all(Array.from({ length: size }, async () => { while (i < list.length) { const k = i++; out[k] = await fn(list[k]); } })); return out; }

/* 1. Baseline: OCR text plus label patterns that know both layouts. */
const M = String.raw`[^\d\n]{0,14}([\d,]+(?:\.\d+)?)`;
const PAT = {
  loan_offer: { loan_amount: `(?:loan amount|loan of)${M}`, interest_rate: String.raw`([\d.]+) ?% ?(?:p\.? ?a|per annum)`, tenure_months: String.raw`(\d+) (?:months|equal)`, emi: `(?:\\(EMI\\)|instal\\w*\\s+of)${M}`, processing_fee: `processing fee(?: incl\\.? gst)?${M}`, insurance_premium: `insurance${M}`, other_charges: `documentation charges${M}`, amount_disbursed: `(?:credited to the\\s+borrower|after charges)${M}`, prepayment_charge_percent: `(?:charge of|pre-closure charge)${M}` },
  hospital_bill: { admission_date: String.raw`admitted\W*([\d/]+)`, discharge_date: String.raw`discharged\W*([\d/]+)`, printed_total: `^\\W*total${M}`, advance_paid: `advance received${M}`, amount_payable: `amount payable${M}` },
  insurance_policy: { sum_insured: `(?:up to|sum insured)[^\\d]{0,20}([\\d,]+)`, annual_premium: `(?:annual premium|premium per year)${M}`, room_rent_limit_per_day: `(?:limited to|\\(per day\\))${M}`, copay_percent: `(?:co-?payment of|co-?pay)${M}`, deductible: `deductible(?: of)?${M}`, waiting_period_months: `(?:waiting\\s+period of|diseases)${M}` },
  job_offer: { annual_ctc: `(?:annual package|cost to company of)[^\\d]{0,20}([\\d,]+)`, bond_amount: `sum of${M}`, bond_months: `within${M}`, notice_days_employee: String.raw`(\d+) days['’]? (?:written|by the employee)`, notice_days_company: String.raw`(\d+) days['’]? (?:notice\.|by the company)` },
};
function patterns(text) {
  const low = text.toLowerCase();
  const type = /patient|inpatient/.test(low) ? 'hospital_bill' : /polic/.test(low) ? 'insurance_policy' : /candidate|employment/.test(low) ? 'job_offer' : /loan/.test(low) ? 'loan_offer' : null;
  if (!type) return {};
  const out = { document_type: type };
  for (const [k, re] of Object.entries(PAT[type])) out[k] = text.match(new RegExp(re, 'im'))?.[1] ?? null;
  const lines = text.split('\n');
  if (type === 'hospital_bill') out.items = lines.flatMap((l) => {
    const date = l.match(/\d\d\/\d\d\/\d{4}/)?.[0]; const name = l.replace(date, '').match(/[A-Za-z][A-Za-z -]+/)?.[0]?.trim();
    const v = l.replace(date, '').match(/\d[\d,]*/g)?.map((x) => num(x)) ?? [];
    if (!date || !name || v.length < 3 || /admitted|discharged/i.test(l)) return [];
    const [a, b, amount] = v.slice(-3); return [{ name, date, quantity: Math.min(a, b), rate: Math.max(a, b), amount }];
  });
  if (type === 'job_offer') out.components = lines.flatMap((l) => { const m = l.match(/^\W*(Basic pay|House rent allowance|Special allowance|Performance bonus.*?\)|Employer PF contribution|Gratuity|Group insurance)\D*([\d,]+)/i); return m ? [{ name: m[1], annual_amount: m[2] }] : []; });
  return out;
}
export async function baseline(ids) {
  const cache = 'test/ocr.json';
  if (existsSync(cache)) return read(cache);
  const out = await pool(ids, 6, async (id) => patterns(await run(`test/${id}.jpg`, 'stdout', '--psm', '4')));
  writeFileSync(cache, JSON.stringify(out, null, 1));
  return out;
}

/* 2. Where on the page is each value? Boxes are fractions of the page. */
const HINT = { interest_rate: 'interest', emi: 'emi', loan_amount: 'amount', processing_fee: 'gst', insurance_premium: 'insurance', other_charges: 'charges', amount_disbursed: 'borrower', printed_total: 'total', advance_paid: 'advance', amount_payable: 'payable', sum_insured: 'to' };
export async function locate(id, facts) {
  const words = read('papers/words.json')[id];
  const same = (w, v) => num(w.t.replace(/[^\d,./%]/g, '')) === num(v) && num(v) != null;
  const box = (ws) => { const x = Math.min(...ws.map((w) => w.x)), y = Math.min(...ws.map((w) => w.y)); return [x / 1000, y / 1414, (Math.max(...ws.map((w) => w.x + w.w)) - x) / 1000, (Math.max(...ws.map((w) => w.y + w.h)) - y) / 1414]; };
  const boxes = {}, used = new Set();
  const rowOf = (w) => words.filter((o) => Math.abs(o.y + o.h / 2 - w.y - w.h / 2) < 14);
  for (const [k, v] of Object.entries(facts)) {
    if (Array.isArray(v)) v.forEach((it, i) => {
      const first = String(it.name).split(' ')[0].toLowerCase();
      const hit = words.find((w) => w.t.toLowerCase() === first && w.x < 420 && !used.has(w) && rowOf(w).some((o) => same(o, it.amount ?? it.annual_amount)));
      if (hit) { used.add(hit); boxes[`${k}.${i}`] = box(rowOf(hit).filter((o) => /\w/.test(o.t))); }
    });
    else if (num(v) != null && k !== 'document_type') {
      const hits = words.filter((w) => (k.endsWith('_date') ? w.t.includes(v) : same(w, v) && /percent|rate/.test(k) === w.t.includes('%')));
      const near = (w) => { const i = words.indexOf(w); return words.slice(Math.max(0, i - 6), i).some((o) => o.t.toLowerCase().includes(HINT[k] ?? '~')) ? 0 : 1; };
      const best = hits.sort((a, b) => near(a) - near(b) || b.h - a.h)[0];
      if (best) boxes[k] = box([best]);
    }
  }
  return boxes;
}
