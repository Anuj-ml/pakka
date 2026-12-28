// Writes the facts of the five sample papers (drawn by tools/samples.mjs) and draws the 40 random papers for scoring. All parties and figures are invented.
import { writeFileSync, mkdirSync } from 'node:fs';
import { browser } from './cdp.mjs';

const n = (v) => Math.round(v).toLocaleString('en-IN');
const rs = (v) => '₹ ' + n(v);
let seed = 20261228;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const pick = (a) => a[Math.floor(rnd() * a.length)];
const chance = (p) => rnd() < p;
const dmy = (d) => `${String(d).padStart(2, '0')}/12/2026`;
const table = (head, rows) => `<table>${head ? `<tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr>` : ''}${rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('')}</table>`;
const kv = (rows) => table(null, rows.filter(Boolean));

const DRAW = {
  loan_offer: (f, v, who) => {
    const cuts = [f.processing_fee && ['Processing fee incl. GST', f.processing_fee], f.insurance_premium && ['Credit shield insurance', f.insurance_premium], f.other_charges && ['Documentation charges', f.other_charges]].filter(Boolean);
    const cutText = cuts.map(([a, b]) => `${a} ${rs(b)}`).join('; ');
    if (v === 0) return `<header style="background:#0f4c81"><h1>${who}</h1><p>Personal loan sanction letter</p></header>
      <p>Dear Customer,</p><p>Congratulations! Your loan is approved.</p>
      <div class="brag"><small>Interest from only</small><b>${f.interest_rate}% p.a.</b><span>Money in your account today</span></div>
      ${kv([['Loan amount', rs(f.loan_amount)], ['Tenure', `${f.tenure_months} months`], ['Monthly instalment (EMI)', rs(f.emi)]])}
      <p>Sign below and your money is on its way.</p><div class="sign"><i>Borrower's signature</i><i>For ${who}</i></div>
      <div class="fine">Terms: ${cuts.length ? `The following shall be deducted at the time of disbursal: ${cutText}. ` : ''}Net amount credited to the borrower: ${rs(f.amount_disbursed)}. ${f.prepayment_charge_percent ? `Foreclosure before the end of the tenure attracts a charge of ${f.prepayment_charge_percent}% of the outstanding principal. ` : ''}The lender's records shall be final. Interest and charges are subject to the schedule available at the branch.</div>`;
    return `<h1 class="plain">${who}</h1><p class="r">Date: ${dmy(4)}<br>Ref: LN/${1000 + Math.floor(rnd() * 8999)}</p><h2>LOAN OFFER</h2>
      <p>We are pleased to offer you a loan of <b>${rs(f.loan_amount)}</b> at an interest rate of <b>${f.interest_rate}%</b> per annum, repayable in ${f.tenure_months} equal monthly instalments of ${rs(f.emi)} each.</p>
      ${cuts.length ? `<h3>Charges</h3>${kv(cuts.map(([a, b]) => [a, rs(b)]))}` : '<p>No fee is charged on this loan.</p>'}
      <p>Amount payable to you after charges: ${rs(f.amount_disbursed)}.</p>${f.prepayment_charge_percent ? `<p>Pre-closure charge: ${f.prepayment_charge_percent}% on the balance.</p>` : '<p>You may close the loan early at no cost.</p>'}
      <div class="sign"><i>Borrower</i><i>Authorised officer</i></div>`;
  },
  hospital_bill: (f, v, who) => `${v === 0 ? `<header style="background:#0b6e5f"><h1>${who}</h1><p>Final inpatient bill</p></header>` : `<h1 class="plain">${who}</h1><h2>PATIENT BILL (IPD)</h2>`}
      <div class="two"><div>Patient: <b>Sample Patient</b><br>Bill no. ${4000 + Math.floor(rnd() * 5000)}</div><div>Admitted: ${f.admission_date}<br>Discharged: ${f.discharge_date}</div></div>
      ${table(v === 0 ? ['Date', 'Particulars', 'Qty', 'Rate', 'Amount'] : ['Particulars', 'Date', 'Rate', 'Qty', 'Amount'], f.items.map((x) => (v === 0 ? [x.date, x.name, x.quantity, n(x.rate), n(x.amount)] : [x.name, x.date, n(x.rate), x.quantity, n(x.amount)])))}
      ${kv([['Total', rs(f.printed_total)], f.advance_paid && ['Advance received', rs(f.advance_paid)], ['<b>Amount payable</b>', `<b>${rs(f.amount_payable)}</b>`]])}
      <p class="fine">Please settle the bill before discharge. Computer generated, no signature required.</p>`,
  insurance_policy: (f, v, who) => v === 0
    ? `<header style="background:#6a2c91"><h1>${who}</h1><p>Family health policy: summary</p></header>
      <div class="brag"><small>Your family is protected up to</small><b>${rs(f.sum_insured)}</b><span>Cashless at our network hospitals</span></div>
      ${kv([['Annual premium', rs(f.annual_premium)], ['Policy term', '1 year'], ['Members', '4']])}<p>Sleep well tonight. We take care of the rest.</p><div class="sign"><i>Proposer's signature</i><i>For ${who}</i></div>
      <div class="fine">Conditions: ${f.room_rent_limit_per_day ? `Room rent is limited to ${rs(f.room_rent_limit_per_day)} per day; where a higher room is used, all associated charges are payable in the same proportion. ` : ''}${f.copay_percent ? `A co-payment of ${f.copay_percent}% applies to each and every claim. ` : ''}${f.deductible ? `A deductible of ${rs(f.deductible)} applies. ` : ''}${f.waiting_period_months ? `Pre-existing diseases are covered after a waiting period of ${f.waiting_period_months} months. ` : ''}Decisions of the claims team are subject to policy wording.</div>`
    : `<h1 class="plain">${who}</h1><h2>POLICY SCHEDULE</h2>${kv([['Sum insured', rs(f.sum_insured)], ['Premium per year', rs(f.annual_premium)], ['Room rent cap (per day)', f.room_rent_limit_per_day ? rs(f.room_rent_limit_per_day) : 'No limit'], ['Co-pay', f.copay_percent ? f.copay_percent + '%' : 'Nil'], f.deductible && ['Deductible', rs(f.deductible)], ['Waiting period, pre-existing diseases', f.waiting_period_months ? f.waiting_period_months + ' months' : 'None']])}<p>This schedule must be read with the policy wording.</p>`,
  job_offer: (f, v, who) => {
    const rows = f.components.map((c) => [c.name, n(c.annual_amount)]);
    const bond = f.bond_amount ? `If the employee leaves within ${f.bond_months} months of joining, a sum of ${rs(f.bond_amount)} shall be payable to the company. ` : '';
    return v === 0
      ? `<header style="background:#b3452c"><h1>${who}</h1><p>Letter of offer</p></header><p>Dear Candidate,</p><p>Welcome aboard! We are delighted to offer you the role of <b>Associate</b>.</p>
      <div class="brag"><small>Your annual package</small><b>${rs(f.annual_ctc)}</b><span>Cost to company (CTC)</span></div>${table(['Component', 'Per year (₹)'], rows)}
      <div class="sign"><i>Candidate's signature</i><i>For ${who}</i></div><div class="fine">Conditions: ${bond}The employee shall give ${f.notice_days_employee} days' written notice to resign. The company may end employment with ${f.notice_days_company} days' notice.</div>`
      : `<h1 class="plain">${who}</h1><h2>EMPLOYMENT OFFER</h2><p>We offer you a position at a total cost to company of <b>${rs(f.annual_ctc)}</b> per annum, made up as follows.</p>${table(['Head', 'Annual amount'], rows)}
      <p>${bond}</p><p>Notice period: ${f.notice_days_employee} days by the employee, ${f.notice_days_company} days by the company.</p><div class="sign"><i>Accepted</i><i>HR</i></div>`;
  },
};

const DAMAGE = ['', 'transform:rotate(-1.8deg) scale(.96)', 'filter:contrast(.72) brightness(1.08)', 'transform:perspective(1800px) rotateX(7deg) rotateY(-5deg) scale(.93);filter:brightness(.86)', 'filter:blur(.7px)'];
const page = (p) => `<!doctype html><meta charset="utf-8"><style>
  body{margin:0;width:1000px;height:1414px;overflow:hidden;background:${p.damage ? '#8d8577' : '#fdfcf7'};font:22px/1.5 ${p.v ? '"Times New Roman",serif' : 'Calibri,Arial,sans-serif'};color:#1b1b1b}
  main{box-sizing:border-box;width:1000px;height:1414px;padding:64px 70px;background:#fdfcf7;position:relative;${p.damage ?? ''}}
  header{margin:-64px -70px 34px;padding:40px 70px 30px;color:#fff}h1{margin:0;font-size:42px;line-height:1.1}header p{margin:6px 0 0;font-size:24px}
  h1.plain{border-bottom:3px double #333;padding-bottom:12px}h2{text-align:center;font-size:27px;letter-spacing:.06em}.r{text-align:right}
  .brag{margin:26px 0;padding:26px;text-align:center;border:3px solid #ddd3b5;border-radius:18px;background:#fff8dc}.brag small,.brag span{display:block;font-size:22px}.brag b{display:block;font-size:84px;line-height:1.15}
  table{width:100%;border-collapse:collapse;margin:20px 0}td,th{border:1px solid #9a958a;padding:10px 14px;text-align:left}td:last-child:not(:first-child),th:last-child{text-align:right}
  .two{display:flex;justify-content:space-between;margin:14px 0}.sign{display:flex;justify-content:space-between;margin-top:90px}.sign i{border-top:2px solid #333;padding:8px 26px}
  .fine{margin-top:44px;font-size:15.5px;line-height:1.45;color:#5c5a55;text-align:justify}footer{position:absolute;left:70px;bottom:26px;font-size:14px;color:#9b2c2c}</style>
  <main>${DRAW[p.facts.document_type](p.facts, p.v, p.who)}<footer>SYNTHETIC SAMPLE: invented parties and figures</footer></main>`;

/* ---------- facts ---------- */
const emiFlat = (a, r, m) => Math.round((a + a * r / 100 * m / 12) / m);
const emiFair = (a, r, m) => { const i = r / 1200; return Math.round(a * i / (1 - (1 + i) ** -m)); };
function loan({ amount, rate, months, flat, fee = 0, cover = 0, other = 0, lost = 0, exit = 0 }) {
  return { document_type: 'loan_offer', loan_amount: amount, interest_rate: rate, tenure_months: months, emi: (flat ? emiFlat : emiFair)(amount, rate, months),
    processing_fee: fee || null, insurance_premium: cover || null, other_charges: other || null, amount_disbursed: amount - fee - cover - other - lost, prepayment_charge_percent: exit || null };
}
function bill({ rows, repeat, late, slip, sumOff = 0, advance = 0, ignore }) {
  const items = rows.map(([name, d, quantity, rate]) => ({ name, date: dmy(d), quantity, rate, amount: quantity * rate }));
  if (slip != null) items[slip].amount += 450;
  if (repeat != null) items.splice(repeat + 1, 0, { ...items[repeat] });
  if (late) items.push({ name: 'Nursing charges', date: dmy(9), quantity: 1, rate: 900, amount: 900 });
  const printed_total = items.reduce((s, x) => s + x.amount, 0) + sumOff;
  return { document_type: 'hospital_bill', admission_date: dmy(2), discharge_date: dmy(6), items, printed_total, advance_paid: advance || null, amount_payable: printed_total - (ignore ? 0 : advance) };
}
function offer(ctc, split, rest) {
  const names = { basic: 'Basic pay', hra: 'House rent allowance', special: 'Special allowance', bonus: 'Performance bonus (variable)', pf: 'Employer PF contribution', gratuity: 'Gratuity', cover: 'Group insurance' };
  const parts = Object.entries(split).map(([k, s]) => ({ name: names[k], annual_amount: Math.round(ctc * s / 100) }));
  parts[0].annual_amount += ctc - parts.reduce((s, p) => s + p.annual_amount, 0);
  return { document_type: 'job_offer', annual_ctc: ctc, components: parts, bond_amount: null, bond_months: null, ...rest };
}

const SAMPLES = [
  { id: 'loan', who: 'Chamak Finance', v: 0, facts: loan({ amount: 100000, rate: 12, months: 24, flat: true, fee: 3540, cover: 4200, other: 1000, lost: 500, exit: 5 }) },
  { id: 'loan-b', who: 'Seedha Credit Society', v: 1, facts: loan({ amount: 100000, rate: 18, months: 24, flat: false, fee: 1000 }) },
  { id: 'hospital', who: 'Nilgagan Hospital', v: 0, facts: bill({ rows: [['Room rent', 2, 4, 4500], ['Doctor visits', 3, 4, 800], ['CBC blood test', 3, 1, 650], ['Chest X-ray', 3, 1, 900], ['IV fluid', 4, 6, 180], ['Medicines', 5, 1, 7340]], repeat: 2, late: true, slip: 4, sumOff: 1000, advance: 10000, ignore: true }) },
  { id: 'insurance', who: 'Chhatri Health Cover', v: 0, facts: { document_type: 'insurance_policy', sum_insured: 500000, annual_premium: 14800, room_rent_limit_per_day: 5000, copay_percent: 20, deductible: null, waiting_period_months: 36 } },
  { id: 'job', who: 'Tezpath Services', v: 0, facts: offer(600000, { basic: 40, hra: 16, bonus: 24, pf: 8, gratuity: 6, cover: 6 }, { bond_amount: 200000, bond_months: 24, notice_days_employee: 90, notice_days_company: 15 }) },
];
const TEST = Array.from({ length: 40 }, (_, i) => {
  const v = Math.floor(i / 4) % 2, base = { id: `t${String(i + 1).padStart(2, '0')}`, v, damage: DAMAGE[Math.floor(rnd() * DAMAGE.length)] };
  const facts = [
    () => { const amount = pick([40000, 75000, 150000, 250000, 60000]); return loan({ amount, rate: pick([9, 11, 13.5, 16, 21]), months: pick([12, 18, 30, 36]), flat: chance(.5), fee: chance(.7) ? pick([999, 1770, 2360, 4130]) : 0, cover: chance(.4) ? pick([1450, 2875, 3600]) : 0, other: chance(.3) ? 750 : 0, lost: chance(.25) ? 600 : 0, exit: chance(.5) ? pick([2, 4, 6]) : 0 }); },
    () => bill({ rows: [['Room rent', 2, pick([3, 4]), pick([2200, 3800, 6100])], ['Doctor visits', 3, pick([2, 5]), pick([500, 700])], [pick(['CBC blood test', 'Urine test', 'ECG']), 3, 1, pick([350, 480, 620])], [pick(['Ultrasound', 'CT scan']), 4, 1, pick([1800, 5200])], ['Dressing', 5, pick([2, 3]), 240], ['Medicines', 5, 1, pick([3125, 6480, 9215])]], repeat: chance(.4) ? pick([2, 3]) : null, late: chance(.35), slip: chance(.4) ? pick([1, 4]) : null, sumOff: chance(.3) ? 500 : 0, advance: chance(.6) ? pick([5000, 8000]) : 0, ignore: chance(.5) }),
    () => ({ document_type: 'insurance_policy', sum_insured: pick([300000, 700000, 1000000]), annual_premium: pick([8900, 12650, 21400]), room_rent_limit_per_day: chance(.6) ? pick([3000, 6000, 7500]) : null, copay_percent: chance(.6) ? pick([10, 15, 30]) : null, deductible: chance(.3) ? pick([10000, 25000]) : null, waiting_period_months: chance(.7) ? pick([12, 24, 48]) : null }),
    () => offer(pick([360000, 480000, 900000, 1250000]), pick([{ basic: 50, hra: 25, special: 25 }, { basic: 45, hra: 20, bonus: 20, pf: 10, gratuity: 5 }, { basic: 40, special: 30, bonus: 15, pf: 7, cover: 8 }]), { ...(chance(.5) ? { bond_amount: pick([50000, 125000]), bond_months: pick([12, 18]) } : {}), notice_days_employee: pick([30, 60, 90]), notice_days_company: pick([15, 30]) }),
  ][i % 4]();
  return { ...base, who: pick(['Udaan', 'Pragati', 'Lehar', 'Kiran']) + ' ' + { loan_offer: 'Capital', hospital_bill: 'Hospital', insurance_policy: 'Health Cover', job_offer: 'Services' }[facts.document_type], facts };
});

rnd(); rnd(); // two draws the old sample pages used: keeps the 40 test papers identical to the ones Patram read
mkdirSync('papers', { recursive: true }); writeFileSync('papers/truth.json', JSON.stringify(SAMPLES.map(({ id, who, facts }) => ({ id, who, facts })), null, 1));
const b = await browser();
for (const [dir, set] of [['test', TEST]]) {
  mkdirSync(dir, { recursive: true });
  const shots = [];
  for (const p of set) { await b.html(page(p)); const jpg = await b.shot(); writeFileSync(`${dir}/${p.id}.jpg`, jpg); shots.push(jpg); }
  writeFileSync(`${dir}/truth.json`, JSON.stringify(set.map(({ id, who, facts }) => ({ id, who, facts })), null, 1));
  // One page per paper, 20 to a PDF, for a single upload to the Playground.
  for (let i = 0; i < shots.length; i += 20) {
    await b.html(`<style>@page{margin:0}body{margin:0}img{display:block;width:1000px;height:1414px;break-after:page}</style>${shots.slice(i, i + 20).map((s) => `<img src="data:image/jpeg;base64,${s.toString('base64')}">`).join('')}`);
    writeFileSync(`${dir}/upload-${i / 20 + 1}.pdf`, await b.pdf(1000, 1414));
  }
  console.log(dir, set.length, 'papers');
}
await b.close();
