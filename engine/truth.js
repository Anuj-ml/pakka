// Sees through a paper: takes the facts Patram read and works out what they really mean.
// Patram reads. This file only does arithmetic. If a fact is missing, the answer is "cannot tell".
export const inr = (n) => '₹' + Math.round(n).toLocaleString('en-IN');
const pct = (n) => (Math.round(n * 10) / 10).toFixed(1).replace(/\.0$/, '') + '%';

/** The JSON inside a model's answer. It sometimes drops a closing bracket, so any that are owed get put back. */
export function readJson(text) {
  const s = String(text), from = s.indexOf('{'), to = s.lastIndexOf('}');
  if (from < 0 || to < from) return null;
  const owed = [];
  let out = '', quoted = false;
  for (let i = from; i <= to; i++) {
    const c = s[i];
    if (quoted) { if (c === '\\') { out += c + s[++i]; continue; } if (c === '"') quoted = false; }
    else if (c === '"') quoted = true;
    else if (c === '{' || c === '[') owed.push(c === '{' ? '}' : ']');
    else if (c === '}' || c === ']') { while (owed.length && owed.at(-1) !== c) out += owed.pop(); owed.pop(); }
    out += c;
  }
  try { return JSON.parse(out + owed.reverse().join('')); } catch { return null; }
}

/** The Playground answers {pages:[{document_type,...}]}; the downloaded model also answers {loan_offer:{...}, hospital_bill:null}, sometimes both at once. */
export function asFacts(v) {
  const page = v?.pages?.[0] ?? v;
  const kind = page?.document_type ?? ['loan_offer', 'hospital_bill', 'insurance_policy', 'job_offer'].find((k) => page?.[k]);
  if (!kind) return null;
  const nested = page[kind]; // sometimes the fields sit one level down, under the type's own name
  return nested ? { document_type: kind, ...nested } : page;
}

/** "₹ 1,00,000/-", "12% p.a.", "24 months" -> number. Anything without a number is null. */
export function num(v, unit) {
  if (typeof v === 'number') return Number.isFinite(v) ? v : null;
  const text = String(v ?? '');
  const m = text.match(/\d[\d,]*(\.\d+)?/);
  if (!m) return null;
  const n = Number(m[0].replaceAll(',', ''));
  return unit === 'months' && /year|yr/i.test(text) ? n * 12 : n;
}

/** Day-first Indian dates, ISO, or "5 Dec 2026" -> sortable number, else null. */
function day(v) {
  const t = String(v ?? '').trim();
  let m;
  if ((m = t.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/))) return Date.UTC(m[1], m[2] - 1, m[3]);
  if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) return Date.UTC(+m[3] < 100 ? 2000 + +m[3] : m[3], m[2] - 1, m[1]);
  if ((m = t.match(/^(\d{1,2})[\s-]+([A-Za-z]{3})[a-z]*[\s,-]+(\d{2,4})/))) {
    const month = 'janfebmaraprmayjunjulaugsepoctnovdec'.indexOf(m[2].toLowerCase()) / 3;
    return Number.isInteger(month) && month >= 0 ? Date.UTC(+m[3] < 100 ? 2000 + +m[3] : m[3], month, m[1]) : null;
  }
  return null;
}

/** Yearly rate at which the instalments repay exactly what was received (monthly IRR x 12). */
export function yearlyRate(received, emi, months) {
  if (!(received > 0 && emi > 0 && months > 0) || emi * months <= received) return 0;
  let lo = 0, hi = 1;
  for (let i = 0; i < 80; i++) {
    const r = (lo + hi) / 2;
    const worth = emi * (1 - (1 + r) ** -months) / r;
    if (worth > received) lo = r; else hi = r;
  }
  return lo * 1200;
}
const fairEmi = (p, rate, n) => { const r = rate / 1200; return r ? p * r / (1 - (1 + r) ** -n) : p / n; };

// A trap: what it is, which printed facts prove it, and the question to ask, in English and Hindi.
const trap = (code, keys, title, detail, ask, askHi, cost = null) => ({ code, keys, title, detail, ask, askHi, cost });

function loan(d) {
  const amount = num(d.loan_amount), rate = num(d.interest_rate), months = num(d.tenure_months, 'months'), emi = num(d.emi);
  const fee = num(d.processing_fee) ?? 0, cover = num(d.insurance_premium) ?? 0, other = num(d.other_charges) ?? 0, exit = num(d.prepayment_charge_percent);
  const listed = fee + cover + other;
  const received = num(d.amount_disbursed) ?? (amount == null ? null : amount - listed);
  const unread = Object.entries({ loan_amount: amount, interest_rate: rate, tenure_months: months, emi }).filter(([, v]) => v == null).map(([k]) => k);
  const traps = [];
  const apr = unread.length && (emi == null || months == null || received == null) ? null : yearlyRate(received, emi, months);
  let hidden = null;
  if (!unread.length) {
    const fair = fairEmi(amount, rate, months);
    hidden = Math.max(0, emi * months - received - (fair * months - amount));
    if (emi > fair * 1.01) traps.push(trap('FLAT_RATE', ['interest_rate', 'emi'], `${pct(rate)} is a flat rate`,
      `Interest is charged on the full ${inr(amount)} every month, even after you have repaid most of it. At a true ${pct(rate)} the EMI would be ${inr(fair)}, not ${inr(emi)}.`,
      'Is this rate flat or reducing? Write the reducing rate and the APR on this paper.', 'यह ब्याज फ्लैट है या घटते बैलेंस पर? घटती दर और APR इसी कागज़ पर लिखकर दीजिए।', (emi - fair) * months));
  }
  if (fee + other > 0) traps.push(trap('FEES_CUT', ['processing_fee', 'other_charges'], `${inr(fee + other)} is cut before you see the money`,
    `You sign for ${amount == null ? 'the full amount' : inr(amount)} and pay interest on all of it, but this part never reaches you.`,
    'Which of these fees can be removed or lowered?', 'इनमें से कौन-सी फीस हट या कम हो सकती है?', fee + other));
  if (cover > 0) traps.push(trap('INSURANCE_ADDED', ['insurance_premium'], `Insurance of ${inr(cover)} is bundled in`,
    'It is taken out of your loan. Ask whether you may refuse it.',
    'Is this insurance compulsory? Show me the rule in writing, or remove it.', 'क्या यह बीमा ज़रूरी है? नियम लिखित में दिखाइए, वरना इसे हटाइए।', cover));
  if (amount != null && num(d.amount_disbursed) != null && amount - listed - received > 1) {
    const gap = amount - listed - received;
    traps.push(trap('UNEXPLAINED_CUT', ['amount_disbursed'], `${inr(gap)} is missing with no reason given`,
      `${inr(amount)} minus the listed charges is ${inr(amount - listed)}. The paper says you receive ${inr(received)}.`,
      `Where did ${inr(gap)} go?`, `${inr(gap)} कहाँ गए?`, gap));
  }
  if (exit > 0) traps.push(trap('PREPAY', ['prepayment_charge_percent'], `Leaving early costs ${pct(exit)}`,
    'If you find a cheaper loan or some spare money, you pay to get out.',
    'Can I close this loan early without a charge?', 'क्या मैं यह लोन बिना चार्ज के जल्दी बंद कर सकता/सकती हूँ?'));
  return { apr, received, repaid: emi && months ? emi * months : null, hidden, unread, traps,
    claim: rate == null ? null : { label: 'The paper says', value: rate, unit: '%', per: 'a year' },
    truth: apr == null ? null : { label: 'You really pay', value: Math.round(apr * 10) / 10, unit: '%', per: 'a year' } };
}

function hospital(d) {
  const items = (Array.isArray(d.items) ? d.items : []).map((x, i) => ({ i, name: String(x?.name ?? '').trim(), when: day(x?.date), date: x?.date, qty: num(x?.quantity), rate: num(x?.rate), amount: num(x?.amount) }));
  const total = num(d.printed_total), advance = num(d.advance_paid) ?? 0, payable = num(d.amount_payable) ?? total, out = day(d.discharge_date);
  const unread = [...(items.length ? [] : ['items']), ...(payable == null ? ['amount_payable'] : [])];
  const traps = [], seen = new Map();
  let fair = 0, printed = 0;
  for (const x of items) {
    printed += x.amount ?? 0;
    const should = x.qty != null && x.rate != null ? x.qty * x.rate : x.amount ?? 0;
    const key = `${x.name.toLowerCase()}|${x.when ?? x.date}|${x.amount}`;
    if (seen.has(key)) { traps.push(trap('REPEATED', [`items.${x.i}`], `${x.name} is billed twice`, `Same day, same amount: ${inr(x.amount)}.`,
      `Was "${x.name}" really done twice? Show me both reports.`, `क्या "${x.name}" सच में दो बार हुआ? दोनों रिपोर्ट दिखाइए।`, x.amount)); continue; }
    seen.set(key, true);
    if (out != null && x.when != null && x.when > out) { traps.push(trap('AFTER_DISCHARGE', [`items.${x.i}`, 'discharge_date'], `${x.name} is charged after discharge`,
      `The charge is dated ${x.date}. The patient left on ${d.discharge_date}.`, `Why is "${x.name}" charged after discharge?`, `छुट्टी के बाद "${x.name}" का चार्ज क्यों लगा है?`, x.amount)); continue; }
    if (x.amount != null && Math.abs(should - x.amount) > 1) traps.push(trap('LINE_MATH', [`items.${x.i}`], `${x.name} does not add up`,
      `${x.qty} × ${inr(x.rate)} is ${inr(should)}. The bill says ${inr(x.amount)}.`, `Please correct "${x.name}" to ${inr(should)}.`, `"${x.name}" को ठीक करके ${inr(should)} कीजिए।`, x.amount - should));
    fair += should;
  }
  if (total != null && items.length && Math.abs(printed - total) > 1) traps.push(trap('TOTAL_MATH', ['printed_total'], `The total is off by ${inr(Math.abs(total - printed))}`,
    `The lines add up to ${inr(printed)}. The bill says ${inr(total)}.`, 'Please add the lines again in front of me.', 'कृपया मेरे सामने दोबारा जोड़िए।', total - printed));
  if (advance > 0 && total != null && payable != null && payable > total - advance + 1) traps.push(trap('ADVANCE_IGNORED', ['advance_paid', 'amount_payable'], `Your ${inr(advance)} advance was not deducted`,
    'It is printed on the bill but not taken off what you owe.', 'Please deduct the advance I already paid.', 'मैंने जो एडवांस दिया था, उसे घटाइए।', payable - (total - advance)));
  const due = Math.max(0, fair - advance);
  return { hidden: unread.length ? null : Math.max(0, payable - due), unread, traps,
    claim: payable == null ? null : { label: 'They ask for', value: payable, unit: '₹' },
    truth: unread.length ? null : { label: 'The bill supports', value: due, unit: '₹' } };
}

/** Simplified claim: room-limit scaling on the whole bill, then deductible, then co-pay. */
function insurance(d, { bill = 400000, room = 10000 } = {}) {
  const cover = num(d.sum_insured), limit = num(d.room_rent_limit_per_day), copay = num(d.copay_percent) ?? 0, first = num(d.deductible) ?? 0, wait = num(d.waiting_period_months, 'months');
  const traps = [], share = limit ? Math.min(1, limit / room) : 1;
  const pays = cover == null ? null : Math.round(Math.min(cover, Math.max(0, bill * share - first) * (1 - copay / 100)));
  if (limit) traps.push(trap('ROOM_LIMIT', ['room_rent_limit_per_day'], `Room limit ${inr(limit)} a day shrinks everything`,
    share < 1 ? `Take a ${inr(room)} room and the insurer may pay only ${pct(share * 100)} of the whole bill, not just of the room.` : `Your room fits the limit. Above ${inr(limit)}, the whole claim can shrink.`,
    'If my room costs more than the limit, is the whole bill reduced?', 'अगर कमरा लिमिट से महंगा हुआ, तो क्या पूरा बिल कम किया जाएगा?', bill * (1 - share)));
  if (copay > 0) traps.push(trap('COPAY', ['copay_percent'], `You pay ${pct(copay)} of every claim`, 'This applies each time, however large the bill.',
    'What is the premium without co-pay?', 'बिना को-पे के प्रीमियम कितना होगा?', bill * share * copay / 100));
  if (first > 0) traps.push(trap('DEDUCTIBLE', ['deductible'], `The first ${inr(first)} is always yours`, 'The policy starts paying only after this.',
    'Is this deductible per year or per claim?', 'यह रकम हर साल कटेगी या हर क्लेम पर?', first));
  if (wait > 0) traps.push(trap('WAITING', ['waiting_period_months'], `Old illnesses are not covered for ${wait} months`, 'Diabetes, blood pressure or anything you already have can be refused until then.',
    'Which of my illnesses are not covered today? Write them down.', 'मेरी कौन-सी बीमारी आज कवर नहीं है? लिखकर दीजिए।'));
  return { pays, bill, room, hidden: pays == null ? null : Math.max(0, Math.min(bill, cover) - pays), unread: cover == null ? ['sum_insured'] : [], traps,
    claim: cover == null ? null : { label: 'The cover says', value: cover, unit: '₹' },
    truth: pays == null ? null : { label: `On a ${inr(bill)} bill it pays`, value: pays, unit: '₹' } };
}

const NOT_MONTHLY = /gratuity|employer|provident|\bpf\b|variable|bonus|incentive|insurance|retention|stock|esop/i;
function job(d) {
  const ctc = num(d.annual_ctc), parts = (Array.isArray(d.components) ? d.components : []).map((c, i) => ({ i, name: String(c?.name ?? ''), amount: num(c?.annual_amount) }));
  const bond = num(d.bond_amount), mine = num(d.notice_days_employee), theirs = num(d.notice_days_company);
  const unread = [...(ctc == null ? ['annual_ctc'] : []), ...(!parts.length || parts.some((p) => p.amount == null) ? ['components'] : [])];
  const padding = parts.filter((p) => NOT_MONTHLY.test(p.name)), traps = [];
  const pad = padding.reduce((s, p) => s + (p.amount ?? 0), 0);
  const monthly = unread.length ? null : (parts.reduce((s, p) => s + p.amount, 0) - pad) / 12;
  if (pad > 0) traps.push(trap('CTC_PADDING', padding.map((p) => `components.${p.i}`), `${inr(pad)} of the salary never arrives monthly`,
    `${padding.map((p) => p.name).join(', ')}. It may come later, or only if targets are met.`,
    'What is my fixed monthly pay before tax, in writing?', 'टैक्स से पहले मेरी पक्की मासिक सैलरी कितनी है? लिखकर दीजिए।', pad));
  if (bond > 0) traps.push(trap('BOND', ['bond_amount', 'bond_months'], `Leaving early costs you ${inr(bond)}`, `A bond holds you${num(d.bond_months, 'months') ? ` for ${num(d.bond_months, 'months')} months` : ''}.`,
    'What training cost does this bond cover? Can it be removed?', 'यह बॉन्ड किस खर्च के लिए है? क्या इसे हटा सकते हैं?', bond));
  if (mine != null && theirs != null && mine > theirs) traps.push(trap('NOTICE_UNEQUAL', ['notice_days_employee', 'notice_days_company'], `You give ${mine} days, they give ${theirs}`,
    'They can let you go much faster than you can leave.', 'Can the notice period be equal for both sides?', 'क्या नोटिस पीरियड दोनों के लिए बराबर हो सकता है?'));
  return { monthly, hidden: monthly == null ? null : pad, unread, traps,
    claim: ctc == null ? null : { label: 'They say', value: ctc / 12, unit: '₹', per: 'a month' },
    truth: monthly == null ? null : { label: 'Fixed pay before tax', value: monthly, unit: '₹', per: 'a month' } };
}

export const KINDS = { loan_offer: ['Loan offer', loan], hospital_bill: ['Hospital bill', hospital], insurance_policy: ['Insurance policy', insurance], job_offer: ['Job offer', job] };

export function seeThrough(d, whatIf) {
  const kind = KINDS[d?.document_type];
  return kind ? { kind: d.document_type, title: kind[0], ...kind[1](d, whatIf) } : null;
}

/** Two loans, one question: which one takes less from you? */
export function duel(a, b) {
  if (a?.apr == null || b?.apr == null) return null;
  const cheaper = a.apr <= b.apr ? 'a' : 'b';
  return { cheaper, fooled: (a.claim?.value < b.claim?.value) !== (cheaper === 'a') };
}
