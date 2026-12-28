// The judge. A claim someone spoke, against the facts Patram read. Plain code decides; no model has a vote.
import { seeThrough, num, inr } from './truth.js';
export { inr };

const p1 = (n) => `${Math.round(n * 10) / 10}%`;
const same = (a, b, slack = .01) => a != null && b != null && Math.abs(a - b) <= Math.max(1, Math.abs(b) * slack);
const WRITE = ['Please write that on this paper and sign it.', 'यह बात इसी कागज़ पर लिखकर साइन कर दीजिए।'];

/** verdict: pakka (paper agrees) | half (true but misleading) | no (paper disagrees) | silent (not on the paper) */
function decide(claim, facts, r) {
  const f = (k, u) => num(facts[k], u), v = claim.value;
  const say = (verdict, paper, keys = [], ask = null, cost = null) => ({ ...claim, verdict, paper, keys, ask: ask ?? (verdict === 'silent' ? WRITE : null), cost });
  const silent = (what) => say('silent', `The paper says nothing about ${what}.`);
  const trap = (code) => r.traps.find((t) => t.code === code);
  const q = (t) => (t ? [t.ask, t.askHi] : null);
  const plain = (key, label, unit = '₹', u) => { const p = f(key, u), show = (x) => (unit === '₹' ? inr(x) : unit === '%' ? p1(x) : `${x} ${unit}`); return p == null ? silent(label) : same(v, p) ? say('pakka', `Printed: ${label} ${show(p)}.`, [key]) : say('no', `The paper says ${show(p)}.`, [key], [`You said ${show(v)}. The paper says ${show(p)}. Which one is right?`, `आपने ${show(v)} कहा। कागज़ पर ${show(p)} है। सही क्या है?`]); };

  switch (claim.intent) {
    case 'rate_is': {
      const p = f('interest_rate'); if (p == null) return silent('the interest rate');
      if (!same(v, p, .001)) return plain('interest_rate', 'interest', '%');
      return r.apr != null && r.apr > p + 1.5 ? say('half', `${p1(p)} is printed. With this EMI and these cuts you really pay ${p1(r.apr)} a year.`, ['interest_rate', 'emi'], q(trap('FLAT_RATE')) ?? ['What is the APR with every charge included?', 'सारे चार्ज जोड़कर APR कितना है?'], r.hidden) : say('pakka', `Printed: ${p1(p)}. With charges it works out to ${p1(r.apr ?? p)}.`, ['interest_rate']);
    }
    case 'reducing': return trap('FLAT_RATE') ? say('no', `This EMI only fits a flat rate. ${trap('FLAT_RATE').detail}`, ['emi', 'interest_rate'], q(trap('FLAT_RATE')), trap('FLAT_RATE').cost) : r.apr != null ? say('pakka', 'The EMI matches a reducing balance.', ['emi']) : silent('how interest is worked out');
    case 'no_fees': {
      const a = f('loan_amount'), cut = a != null && r.received != null ? a - r.received : (f('processing_fee') ?? 0) + (f('insurance_premium') ?? 0) + (f('other_charges') ?? 0);
      return cut > 1 ? say('no', `${inr(cut)} is cut before the money reaches you.`, ['processing_fee', 'insurance_premium', 'other_charges', 'amount_disbursed'].filter((k) => f(k) != null), [`Then why is ${inr(cut)} cut on this paper?`, `तो कागज़ पर ${inr(cut)} क्यों कट रहे हैं?`], cut) : r.received != null ? say('pakka', 'The full amount reaches you. No cut is printed.', ['amount_disbursed']) : silent('charges');
    }
    case 'fee_is': {
      const all = ['processing_fee', 'other_charges', 'insurance_premium'].filter((k) => f(k) != null), one = all.find((k) => same(v, f(k)));
      if (!all.length) return silent('that fee');
      const sum = all.reduce((s, k) => s + f(k), 0);
      return one && all.length > 1 ? say('half', `That fee is printed, but the cuts add up to ${inr(sum)}.`, all, ['Which of these can be removed?', 'इनमें से कौन-सी फीस हट सकती है?'], sum - v) : one ? say('pakka', `Printed: ${inr(f(one))}.`, [one]) : plain('processing_fee', 'a fee of');
    }
    case 'full_amount': {
      const a = f('loan_amount'), got = r.received; if (got == null) return silent('what reaches your account');
      return same(v ?? a, got, .0005) ? say('pakka', `${inr(got)} reaches you.`, ['amount_disbursed']) : say('no', `Only ${inr(got)} reaches you.`, ['amount_disbursed'], [`The paper pays out ${inr(got)}. Where is the other ${inr((v ?? a) - got)}?`, `कागज़ पर सिर्फ ${inr(got)} मिल रहे हैं। बाकी ${inr((v ?? a) - got)} कहाँ हैं?`], (v ?? a) - got);
    }
    case 'exit_free': { const e = f('prepayment_charge_percent'); return e > 0 ? say('no', `Closing early costs ${p1(e)} of what is left.`, ['prepayment_charge_percent'], ['Then please strike out the closing charge and sign next to it.', 'तो जल्दी बंद करने का चार्ज काटकर साइन कर दीजिए।']) : silent('closing early'); }
    case 'insurance_none': { const c = f('insurance_premium'); return c > 0 ? say('no', `${inr(c)} of insurance is already inside this loan.`, ['insurance_premium'], ['Then remove the insurance and print the paper again.', 'तो बीमा हटाकर कागज़ दोबारा छापिए।'], c) : say('pakka', 'No insurance is printed on this paper.', []); }
    case 'emi_is': return plain('emi', 'an EMI of');
    case 'tenure_is': return plain('tenure_months', 'a tenure of', 'months', 'months');

    case 'total_right': return r.hidden > 0 ? say('no', `The bill does not hold up. ${inr(r.hidden)} is in question.`, r.traps.flatMap((t) => t.keys), ['Please go through these lines with me, one by one.', 'कृपया ये लाइनें मेरे साथ एक-एक करके देखिए।'], r.hidden) : r.truth ? say('pakka', 'Every line and the total add up.', ['printed_total']) : silent('enough to check the total');
    case 'once_only': { const t = trap('REPEATED'); return t ? say('no', `${t.title}. ${t.detail}`, t.keys, q(t), t.cost) : say('pakka', 'No line is repeated.', []); }
    case 'days_right': { const t = trap('AFTER_DISCHARGE'); return t ? say('no', `${t.title}. ${t.detail}`, t.keys, q(t), t.cost) : facts.discharge_date ? say('pakka', 'No charge is dated after discharge.', ['discharge_date']) : silent('the discharge date'); }
    case 'advance_done': { const t = trap('ADVANCE_IGNORED'), a = f('advance_paid'); return t ? say('no', `${t.title}.`, t.keys, q(t), t.cost) : a ? say('pakka', `Your ${inr(a)} advance is taken off.`, ['advance_paid']) : silent('an advance'); }
    case 'amount_is': { const p = f('amount_payable') ?? f('printed_total'); return p != null && same(v, p) && r.hidden > 0 ? say('half', `${inr(p)} is printed, but the lines support only ${inr(r.truth.value)}.`, ['amount_payable'], ['Please add the lines again in front of me.', 'कृपया मेरे सामने दोबारा जोड़िए।'], r.hidden) : plain('amount_payable', 'a payable amount of'); }

    case 'cover_is': { const c = f('sum_insured'); return c != null && same(v, c) && r.hidden > 0 ? say('half', `${inr(c)} is the ceiling. On a ${inr(r.bill)} bill with a ${inr(r.room)} room it pays about ${inr(r.pays)}.`, ['sum_insured'], ['How much would you pay on a ₹4,00,000 bill? Write it here.', '₹4,00,000 के बिल पर आप कितना देंगे? यहाँ लिखिए।'], r.hidden) : plain('sum_insured', 'cover of'); }
    case 'pays_all': { const c = f('copay_percent'), l = f('room_rent_limit_per_day'), d = f('deductible'), keys = [c && 'copay_percent', l && 'room_rent_limit_per_day', d && 'deductible'].filter(Boolean);
      return keys.length ? say('no', [c && `You pay ${p1(c)} of every claim.`, d && `The first ${inr(d)} is yours.`, l && `Rooms above ${inr(l)} a day shrink the claim.`].filter(Boolean).join(' '), keys, q(trap('COPAY') ?? trap('DEDUCTIBLE') ?? trap('ROOM_LIMIT')), r.hidden) : say('pakka', 'No co-pay, deductible or room limit is printed.', ['sum_insured']); }
    case 'any_room': { const l = f('room_rent_limit_per_day'); return l ? say('no', `Rooms are limited to ${inr(l)} a day. Go above it and the whole claim shrinks.`, ['room_rent_limit_per_day'], q(trap('ROOM_LIMIT')), trap('ROOM_LIMIT').cost || null) : /no limit/i.test(String(facts.room_rent_limit_per_day)) ? say('pakka', 'Printed: no room limit.', ['room_rent_limit_per_day']) : silent('a room limit'); }
    case 'illness_day_one': { const w = f('waiting_period_months', 'months'); return w > 0 ? say('no', `Old illnesses wait ${w} months.`, ['waiting_period_months'], q(trap('WAITING'))) : silent('a waiting period'); }
    case 'premium_is': return plain('annual_premium', 'a yearly premium of');

    case 'monthly_is': { const m = r.monthly, c = f('annual_ctc'); if (m == null) return silent('monthly pay');
      return same(v, m, .02) ? say('pakka', `Fixed pay works out to ${inr(m)} a month before tax.`, ['annual_ctc']) : v < m ? say('pakka', `The paper supports up to ${inr(m)} a month before tax.`, ['annual_ctc']) : say('no', `Fixed pay is ${inr(m)} a month before tax.${same(v, c / 12, .02) ? ' The rest is bonus, PF and other extras.' : ''}`, trap('CTC_PADDING')?.keys ?? ['annual_ctc'], q(trap('CTC_PADDING')) ?? ['Write my fixed monthly pay here.', 'मेरी पक्की मासिक सैलरी यहाँ लिखिए।'], (v - m) * 12); }
    case 'ctc_is': { const c = f('annual_ctc'); return same(v, c) && r.hidden > 0 ? say('half', `${inr(c)} is printed, but ${inr(r.hidden)} of it never arrives monthly.`, ['annual_ctc'], q(trap('CTC_PADDING')), r.hidden) : plain('annual_ctc', 'a package of'); }
    case 'bonus_sure': { const i = (facts.components ?? []).findIndex((x) => /variable|bonus|incentive/i.test(x?.name)); if (i < 0) return silent('a bonus'); const x = facts.components[i]; return /variable|performance|target/i.test(x.name) ? say('no', `The paper calls it “${x.name}”. Variable is not guaranteed.`, [`components.${i}`], ['Please write “guaranteed” next to the bonus and sign it.', 'बोनस के आगे “गारंटी” लिखकर साइन कीजिए।'], num(x.annual_amount)) : say('silent', 'A bonus is listed, but not guaranteed in writing.', [`components.${i}`]); }
    case 'no_bond': { const b = f('bond_amount'); return b > 0 ? say('no', `${trap('BOND').title}. ${trap('BOND').detail}`, trap('BOND').keys, q(trap('BOND')), b) : silent('a bond'); }
    case 'notice_is': return plain('notice_days_employee', 'a notice period of', 'days');
    default: return say('silent', 'That promise is not on the paper.');
  }
}

/** The same finding in Hindi, from the same numbers. */
function hindi(j, facts, r) {
  const f = (k, u) => num(facts[k], u), a = f('loan_amount'), t = (c) => r.traps.find((x) => x.code === c), item = (c) => facts.items?.[t(c)?.keys[0].split('.')[1]];
  if (j.verdict === 'silent') return j.intent === 'bonus_sure' && j.keys.length ? 'बोनस लिखा है, पर उसकी गारंटी नहीं लिखी।' : 'यह बात कागज़ पर कहीं नहीं लिखी।';
  const value = { rate_is: ['interest_rate', p1], emi_is: ['emi', inr], tenure_is: ['tenure_months', (x) => `${x} महीने`], fee_is: ['processing_fee', inr], amount_is: ['amount_payable', inr], cover_is: ['sum_insured', inr], premium_is: ['annual_premium', inr], ctc_is: ['annual_ctc', inr], notice_is: ['notice_days_employee', (x) => `${x} दिन`] }[j.intent];
  if (j.verdict === 'half') return { rate_is: `${p1(f('interest_rate') ?? 0)} छपा है, पर कटौती और EMI जोड़कर असल में ${p1(r.apr ?? 0)} सालाना पड़ता है।`, fee_is: `यह फीस छपी है, पर कुल कटौती ${inr(['processing_fee', 'other_charges', 'insurance_premium'].reduce((s, k) => s + (f(k) ?? 0), 0))} है।`,
    amount_is: `${inr(f('amount_payable') ?? 0)} छपा है, पर बिल की लाइनें सिर्फ ${inr(r.truth?.value ?? 0)} बनाती हैं।`, cover_is: `${inr(f('sum_insured') ?? 0)} ऊपरी सीमा है। ${inr(r.bill ?? 0)} के बिल और ${inr(r.room ?? 0)} के कमरे पर करीब ${inr(r.pays ?? 0)} मिलेंगे।`, ctc_is: `${inr(f('annual_ctc') ?? 0)} छपा है, पर ${inr(r.hidden ?? 0)} हर महीने नहीं मिलता।` }[j.intent];
  if (value) return j.verdict === 'pakka' ? `कागज़ पर भी ${value[1](f(value[0], value[0] === 'tenure_months' ? 'months' : undefined) ?? j.value)} है।` : `कागज़ पर ${value[1](f(value[0], value[0] === 'tenure_months' ? 'months' : undefined))} लिखा है।`;
  if (j.verdict === 'pakka') return j.intent === 'monthly_is' ? `पक्की सैलरी टैक्स से पहले ${inr(r.monthly)} महीना बनती है।` : 'कागज़ भी यही कहता है।';
  return { no_fees: `पैसा हाथ में आने से पहले ही ${inr(j.cost ?? 0)} कट जाते हैं।`, reducing: 'यह EMI सिर्फ फ्लैट रेट पर बैठती है।', full_amount: `आपको सिर्फ ${inr(r.received ?? a ?? 0)} मिलेंगे।`, exit_free: `जल्दी बंद करने पर बाकी रकम का ${p1(f('prepayment_charge_percent') ?? 0)} देना होगा।`, insurance_none: `इस लोन में ${inr(f('insurance_premium') ?? 0)} का बीमा पहले से जुड़ा है।`,
    total_right: `बिल सही नहीं बैठता। ${inr(r.hidden ?? 0)} पर सवाल है।`, once_only: `"${item('REPEATED')?.name}" दो बार लगाया गया है।`, days_right: `"${item('AFTER_DISCHARGE')?.name}" छुट्टी के बाद की तारीख का है।`, advance_done: `आपका ${inr(f('advance_paid') ?? 0)} एडवांस घटाया नहीं गया।`,
    pays_all: [f('copay_percent') && `हर क्लेम का ${p1(f('copay_percent'))} आप देंगे।`, f('deductible') && `पहले ${inr(f('deductible'))} आपके।`, f('room_rent_limit_per_day') && `${inr(f('room_rent_limit_per_day'))} रोज़ से महंगे कमरे पर क्लेम घटेगा।`].filter(Boolean).join(' '), any_room: `कमरे की सीमा ${inr(f('room_rent_limit_per_day') ?? 0)} रोज़ है। उससे ऊपर पूरा क्लेम घटता है।`, illness_day_one: `पुरानी बीमारियों के लिए ${f('waiting_period_months', 'months')} महीने रुकना होगा।`,
    monthly_is: `पक्की सैलरी टैक्स से पहले ${inr(r.monthly ?? 0)} महीना है। बाकी बोनस, PF वगैरह है।`, bonus_sure: 'कागज़ पर बोनस “variable” है। यानी गारंटी नहीं।', no_bond: `जल्दी छोड़ने पर ${inr(f('bond_amount') ?? 0)} देने होंगे।` }[j.intent];
}
export function judge(claim, facts) { const r = seeThrough(facts), j = r && decide(claim, facts, r); return j && { ...j, paperHi: hindi(j, facts, r) }; }

/** The page to put in front of them: everything said that the paper does not back. */
export const toWrite = (cards) => cards.filter((c) => c.verdict !== 'pakka');
