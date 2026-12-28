import test from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync } from 'node:fs';
import { hear, normal } from './hear.js'; import { judge } from './pakka.js';
const S = Object.fromEntries(JSON.parse(readFileSync(new URL('../papers/samples.json', import.meta.url))).map((s) => [s.id, s.facts]));
const check = (id, text) => hear(text, S[id].document_type).map((c) => { const j = judge(c, S[id]); return `${j.intent}:${j.verdict}`; }).join(' ');

test('spoken numbers', () => {
  assert.equal(normal('one lakh twenty four thousand'), '124000');
  assert.equal(normal('₹1,00,000'), 'rs 100000'); assert.equal(normal('पाँच लाख'), '500000');
  assert.equal(normal('do not worry'), 'do not worry'); assert.equal(normal('barah percent'), '12 percent');
});
for (const [id, said, want] of [
  ['loan', 'Interest is just 12 percent.', 'rate_is:half'], ['loan-b', 'The rate is eighteen percent.', 'rate_is:pakka'], ['loan', 'Only ten percent interest.', 'rate_is:no'],
  ['loan', 'There are no hidden charges.', 'no_fees:no'], ['loan', 'Koi charge nahi lagega sir.', 'no_fees:no'], ['loan', 'कोई चार्ज नहीं है।', 'no_fees:no'],
  ['loan', 'You get the full one lakh in your account.', 'full_amount:no'], ['loan', 'You can close it anytime, no penalty.', 'exit_free:no'], ['loan-b', 'Close it any time, free.', 'exit_free:silent'],
  ['loan', 'EMI is only 5,167 a month.', 'emi_is:pakka'], ['loan', 'The insurance is optional.', 'insurance_none:no'], ['loan', 'It is a reducing balance loan.', 'reducing:no'], ['loan-b', 'It is reducing balance.', 'reducing:pakka'],
  ['loan', 'After six months I will lower your rate, trust me.', 'other:silent'], ['loan', 'Are there any charges?', ''], ['loan', 'Good morning sir, please sit down.', ''],
  ['hospital', 'Nothing is billed twice.', 'once_only:no'], ['hospital', 'Your advance is already adjusted.', 'advance_done:no'], ['hospital', 'The total is correct, computer does it.', 'total_right:no'],
  ['insurance', 'You are covered for five lakh rupees.', 'cover_is:half'], ['insurance', 'Take any room you like.', 'any_room:no'], ['insurance', 'Your diabetes is covered from day one.', 'illness_day_one:no'], ['insurance', 'आपकी जेब से कुछ नहीं जाएगा।', 'pays_all:no'],
  ['job', 'Fifty thousand a month in hand.', 'monthly_is:no'], ['job', 'There is no bond.', 'no_bond:no'], ['job', 'The bonus is guaranteed, everyone gets it.', 'bonus_sure:no'], ['job', 'The notice period is 30 days.', 'notice_is:no'],
]) test(`${id}: ${said}`, () => assert.equal(check(id, said), want));
test('a number with "and" inside is one number', () => assert.equal(check('loan', 'EMI is only five thousand one hundred and sixty seven a month.'), 'emi_is:pakka'));
test('a topic asked and answered', () => assert.equal(check('loan', 'Insurance? That is optional.'), 'insurance_none:no'));
test('a short opener joins what follows', () => { assert.equal(check('loan', 'Insurance, that is optional, it is your choice.'), 'insurance_none:no'); const [c, more] = hear('After 6 months, I will reduce your rate myself.', 'loan_offer'); assert.equal(c.quote, 'After 6 months, I will reduce your rate myself.'); assert.equal(more, undefined); });
test('closing early is one promise, not two', () => assert.equal(check('loan', 'लोन कभी भी बंद कीजिए, कोई चार्ज नहीं।'), 'exit_free:no'));
test('a missing fact is never a lie', () => { const j = judge({ intent: 'emi_is', value: 900, quote: '' }, { document_type: 'loan_offer' }); assert.equal(j.verdict, 'silent'); });
test('every verdict on the practice pitches also has a Hindi sentence', () => {
  const pitches = JSON.parse(readFileSync(new URL('../voice/pitches.json', import.meta.url)));
  for (const [id, p] of Object.entries(pitches)) for (const l of p.lines) for (const c of hear(l, S[p.paper ?? id].document_type)) { const j = judge(c, S[p.paper ?? id]); assert.ok(j.paperHi && !/undefined|NaN|null/.test(j.paperHi + j.paper), `${id}: ${l} -> ${j.paperHi}`); }
});

test('the zeros inside a figure are not a promise of "no fee"', () => {
  for (const said of ['The processing fee is just 1000 rupees.', 'Processing fee is 1,500']) assert.equal(hear(said, 'loan_offer')[0].intent, 'fee_is', said);
  assert.equal(hear('There is 0 processing fee', 'loan_offer')[0].intent, 'no_fees');
});
