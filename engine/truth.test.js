import test from 'node:test';
import assert from 'node:assert/strict';
import { seeThrough, yearlyRate, num, asFacts, readJson } from './truth.js';

const codes = (r) => r.traps.map((t) => t.code).sort();

test('finds the real yearly rate behind a flat rate', () => {
  // Published equivalents: 10% flat for 12 months is about 17.97%; 12% flat for 24 months about 21.57%.
  assert.ok(Math.abs(yearlyRate(100000, 110000 / 12, 12) - 17.97) < 0.05);
  assert.ok(Math.abs(yearlyRate(100000, 124000 / 24, 24) - 21.57) < 0.05);
});

test('an honest reducing-rate loan has nothing to reveal', () => {
  const r = seeThrough({ document_type: 'loan_offer', loan_amount: '₹1,00,000', interest_rate: '18%', tenure_months: 24, emi: '4,992', amount_disbursed: '1,00,000' });
  assert.deepEqual(codes(r), []);
  assert.ok(Math.abs(r.apr - 18) < 0.1);
});

test('a flat loan with deductions is seen through', () => {
  const r = seeThrough({ document_type: 'loan_offer', loan_amount: 100000, interest_rate: '12% p.a.', tenure_months: '24 months', emi: '5,167', processing_fee: '3,540', insurance_premium: '4,200', amount_disbursed: '91,260', prepayment_charge_percent: '5%' });
  assert.deepEqual(codes(r), ['FEES_CUT', 'FLAT_RATE', 'INSURANCE_ADDED', 'PREPAY', 'UNEXPLAINED_CUT']); // 1,000 is missing with no reason
  assert.ok(r.apr > 30 && r.apr < 33);
  assert.match(r.traps.find((t) => t.code === 'UNEXPLAINED_CUT').title, /1,000/);
});

test('a loan paper without an EMI is not given an invented rate', () => {
  const r = seeThrough({ document_type: 'loan_offer', loan_amount: 100000, interest_rate: '12%', tenure_months: 24, emi: null });
  assert.equal(r.apr, null);
  assert.equal(r.truth, null);
  assert.ok(r.unread.includes('emi'));
});

test('a hospital bill is recomputed line by line', () => {
  const items = [
    { name: 'Room rent', date: '02/12/2026', quantity: 3, rate: 4000, amount: 12000 },
    { name: 'CBC blood test', date: '03/12/2026', quantity: 1, rate: 600, amount: 600 },
    { name: 'CBC blood test', date: '03/12/2026', quantity: 1, rate: 600, amount: 600 },
    { name: 'IV fluid', date: '03/12/2026', quantity: 4, rate: 150, amount: 1600 },
    { name: 'Nursing', date: '09/12/2026', quantity: 1, rate: 900, amount: 900 },
  ];
  const r = seeThrough({ document_type: 'hospital_bill', items, printed_total: 16700, advance_paid: 5000, amount_payable: 16700, discharge_date: '05/12/2026' });
  assert.deepEqual(codes(r), ['ADVANCE_IGNORED', 'AFTER_DISCHARGE', 'LINE_MATH', 'REPEATED', 'TOTAL_MATH']);
  assert.equal(r.hidden, 16700 - (12000 + 600 + 600 - 5000));
});

test('an insurance cover shrinks by its own conditions', () => {
  const r = seeThrough({ document_type: 'insurance_policy', sum_insured: 500000, room_rent_limit_per_day: 5000, copay_percent: 20, waiting_period_months: 36 }, { bill: 400000, room: 10000 });
  assert.equal(r.pays, 160000); // half for the room limit, then 80% of that
  assert.deepEqual(codes(r), ['COPAY', 'ROOM_LIMIT', 'WAITING']);
});

test('a job offer shows what reaches you every month', () => {
  const r = seeThrough({ document_type: 'job_offer', annual_ctc: '6,00,000', components: [
    { name: 'Basic pay', annual_amount: 240000 }, { name: 'House rent allowance', annual_amount: 120000 },
    { name: 'Performance bonus (variable)', annual_amount: 120000 }, { name: 'Employer PF', annual_amount: 60000 },
    { name: 'Gratuity', annual_amount: 30000 }, { name: 'Group insurance', annual_amount: 30000 }],
    bond_amount: 200000, bond_months: 24, notice_days_employee: 90, notice_days_company: 15 });
  assert.equal(r.monthly, 30000);
  assert.deepEqual(codes(r), ['BOND', 'CTC_PADDING', 'NOTICE_UNEQUAL']);
});

test('numbers are read in the ways Indian papers print them', () => {
  assert.equal(num('₹ 1,00,000/-'), 100000);
  assert.equal(num('Rs. 5,166.67'), 5166.67);
  assert.equal(num('not stated'), null);
  assert.equal(num('2 years', 'months'), 24);
});

test('a page is understood in either shape Patram answers in', () => {
  const want = { document_type: 'loan_offer', emi: '5,167' };
  assert.deepEqual(asFacts({ pages: [want] }), want);
  assert.deepEqual(asFacts({ loan_offer: { emi: '5,167' }, hospital_bill: null, job_offer: null }), want);
  assert.deepEqual(asFacts({ pages: [{ document_type: 'loan_offer', loan_offer: { emi: '5,167' }, job_offer: null }] }), want);
  assert.equal(asFacts({ hello: 1 }), null);
  assert.equal(asFacts(null), null);
});

test('an answer with a dropped closing brace is still read', () => {
  const dropped = '{"pages": [{"document_type": "job_offer", "job_offer": {"parts": [{"name": "Basic {pay]"}], "annual_ctc": "6,00,000"}]}';
  assert.equal(asFacts(readJson('```json\n' + dropped)).annual_ctc, '6,00,000');
  assert.deepEqual(readJson('Here: {"a": [1, 2]} done'), { a: [1, 2] });
  assert.equal(readJson('no page here'), null);
});
