// Turns speech into claims. Rules for English, Hinglish and Hindi; a language model can add claims, never verdicts.
const DEV = '०१२३४५६७८९';
const SMALL = { zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, saat: 7, aath: 8, nau: 9, das: 10, gyarah: 11, barah: 12, baarah: 12, pandrah: 15, solah: 16, atharah: 18, bees: 20, chaubis: 24, pachees: 25, pachchees: 25, tees: 30, chalis: 40, pachaas: 50, pachas: 50,
  'एक': 1, 'दो': 2, 'तीन': 3, 'चार': 4, 'पांच': 5, 'पाँच': 5, 'छह': 6, 'छः': 6, 'सात': 7, 'आठ': 8, 'नौ': 9, 'दस': 10, 'बारह': 12, 'पंद्रह': 15, 'अठारह': 18, 'बीस': 20, 'चौबीस': 24, 'पच्चीस': 25, 'तीस': 30, 'चालीस': 40, 'पचास': 50 };
const BIG = { hundred: 100, sau: 100, 'सौ': 100, thousand: 1e3, hazaar: 1e3, hazar: 1e3, 'हजार': 1e3, 'हज़ार': 1e3, lakh: 1e5, lakhs: 1e5, lac: 1e5, laakh: 1e5, 'लाख': 1e5, crore: 1e7, crores: 1e7, karod: 1e7, 'करोड़': 1e7 };
const UNIT = /^(%|percent|per|pratishat|प्रतिशत|taka|takka|टका|months?|mahine|mahina|महीने|days?|din|दिन|years?|saal|साल|rupees?|rupaye|रुपये|rs|hours?|ghante|घंटे)/;
const AMBIGUOUS = new Set(['one', 'ek', 'do', 'एक', 'दो', 'char', 'das', 'nau', 'saat']);

/** "one lakh twenty four thousand" -> "124000". Everything lower case, digits plain. */
export function normal(text) {
  const words = String(text).toLowerCase().normalize('NFC')
    .replace(/[०-९]/g, (d) => DEV.indexOf(d)).replace(/(\d),(?=\d)/g, '$1').replace(/[₹]/g, ' rs ').replace(/%/g, ' percent ')
    .replace(/(\d)(?=[a-z\u0900-\u097f])/g, '$1 ').replace(/([a-z])-(?=[a-z])/g, '$1 ').replace(/[’']/g, '')
    .replace(/([.?!,;:।])(?=\s|$)/g, ' $1 ').split(/\s+/).filter(Boolean);
  const out = [];
  for (let i = 0; i < words.length;) {
    let total = 0, cur = 0, n = 0, j = i;
    for (; j < words.length; j++) {
      const w = words[j], digits = /^\d+(\.\d+)?$/.test(w);
      if (digits || w in SMALL) { if (n && digits) break; cur += digits ? +w : SMALL[w]; n++; }
      else if (w in BIG && n) { const b = BIG[w]; if (b === 100) cur *= 100; else { total += cur * b; cur = 0; } n++; }
      else if (w === 'and' && n && /^(hundred|thousand|lakh|lakhs)$/.test(words[j - 1]) && (words[j + 1] in SMALL || /^\d+$/.test(words[j + 1] ?? ''))) continue; // one hundred and sixty
      else break;
    }
    const lone = j === i + 1 && AMBIGUOUS.has(words[i]) && !UNIT.test(words[j] ?? '');
    if (n && !lone) { out.push(String(Math.round((total + cur) * 100) / 100)); i = j; } else out.push(words[i++]);
  }
  return out.join(' ');
}

const PCT = /(\d+(?:\.\d+)?) (?:percent|per cent|pratishat|प्रतिशत|taka|takka|टका)/, MONTHS = /(\d+) (?:months?|mahine|mahina|महीने|महीना)/, YEARS = /(\d+) (?:years?|saal|साल)/, DAYS = /(\d+) (?:days?|din|दिन)/;
const money = (t) => { const m = [...t.matchAll(/(?<![\d.])(\d+(?:\.\d+)?)(?! ?(?:percent|per cent|pratishat|प्रतिशत|taka|टका|months?|mahine|महीने|days?|din|दिन|years?|saal|साल|hours?|minutes?))/g)].map((x) => +x[1]).filter((x) => x >= 100); return m[0] ?? null; };
const pct = (t) => (t.match(PCT) ? +t.match(PCT)[1] : null);
const months = (t) => (t.match(MONTHS) ? +t.match(MONTHS)[1] : t.match(YEARS) ? +t.match(YEARS)[1] * 12 : null);
const days = (t) => (t.match(DAYS) ? +t.match(DAYS)[1] : t.match(MONTHS) ? +t.match(MONTHS)[1] * 30 : null);

const NO = '(?:no|zero|(?<![\\d.])0(?![\\d.])|without|not any|never|nahi|nahin|nahi+n?|bina|koi .{0,24}nahi|नहीं|बिना|शून्य|ज़ीरो|जीरो|free|nil|waived?|maaf|माफ)';
const near = (a, b, gap = 28) => new RegExp(`${a}.{0,${gap}}${b}|${b}.{0,${gap}}${a}`);
const CHARGE = '(?:charges?|fees?|cost|deductions?|kharcha|katega|katauti|चार्ज|फीस|कटौती|खर्च)';

// Each rule: which papers it fits, what to look for, and the number it carries.
const RULES = [
  ['loan_offer', 'exit_free', (t) => (near('(?:clos\\w*|prepay\\w*|pre pay\\w*|foreclos\\w*|early|jaldi|band|जल्दी|बंद)', `(?:${NO}|penalty|any ?time|whenever|jab cha\\w*|kabhi bhi|kabhi|कभी|जब चा)`, 40).test(t) && /loan|clos|prepay|pre pay|foreclos|penalty|band|बंद|लोन/.test(t) && !pct(t))],
  ['loan_offer', 'insurance_none', (t) => /insuranc|bima|beema|बीमा|इंश्योरेंस|इंश्योरंस/.test(t) && near('(?:insuranc\\w*|bima|beema|बीमा|इंश्योरेंस|इंश्योरंस)', `(?:${NO}|optional|your choice|marzi|मर्ज़ी|मर्जी|not compulsory|zaroori nahi)`, 30).test(t)],
  ['loan_offer', 'no_fees', (t) => near(NO, CHARGE, 26).test(t) && !/clos|prepay|foreclos|penalty|late|band kar|बंद|insuranc|bima|बीमा/.test(t)],
  ['loan_offer', 'fee_is', (t) => /processing|fee\b|fees|charge|फीस|चार्ज/.test(t) && !near(NO, CHARGE, 26).test(t) && money(t)],
  ['loan_offer', 'emi_is', (t) => /emi|instal|kist|qist|किस्त|ईएमआई|a month|per month|every month|mahine ka|महीने का/.test(t) && money(t)],
  ['loan_offer', 'reducing', (t) => /reducing|diminishing|ghat(?:te|ta)|घटते|घटती|घटता/.test(t)],
  ['loan_offer', 'rate_is', (t) => /interest|rate|byaj|byaaj|sood|ब्याज|percent|प्रतिशत|taka|टका/.test(t) && !/processing|clos|prepay|penalty/.test(t) && pct(t)],
  ['loan_offer', 'full_amount', (t) => /(?:full|entire|whole|complete|poora|pura|poore|pure|पूरा|पूरे).{0,34}(?:amount|money|account|hand|milega|milenge|aayega|aa jayega|lakh|\d{4,}|मिलेगा|मिलेंगे|खाते)|\d{4,}.{0,30}(?:in (?:your|the) (?:account|hand)|in hand|account me|khate me|khaate me|खाते में|हाथ में)/.test(t) && (money(t) ?? true)],
  ['loan_offer', 'tenure_is', (t) => /tenure|repay|period|chuka|for \d+|चुका|अवधि|months|mahine|महीने/.test(t) && !/emi|after|baad|बाद|first|skip|holiday/.test(t) && months(t)],

  ['hospital_bill', 'advance_done', (t) => /advance|deposit|jama|एडवांस|जमा/.test(t) && /adjust|deduct|minus|less|kaat|kat|ghata|include|already|taken off|घटा|काट|एडजस्ट/.test(t)],
  ['hospital_bill', 'once_only', (t) => /(?:twice|double|duplicate|repeat|do baar|2 baar|दो बार|डबल)/.test(t) && new RegExp(NO + "|nothing|dont|didnt|isnt|wont").test(t) || /(?:only|just) (?:once|1 time)|ek hi baar|एक ही बार/.test(t)],
  ['hospital_bill', 'days_right', (t) => /(?:only|sirf|just).{0,30}(?:days?|stay|admitted|din|दिन)|after discharge|discharge ke baad|छुट्टी के बाद/.test(t)],
  ['hospital_bill', 'total_right', (t) => /(?:total|bill|calculation|hisaab|hisab|computer|sum|टोटल|हिसाब|बिल).{0,44}(?:correct|right|accurate|final|sahi|theek|checked|perfect|mistake|galat|galti|सही|ठीक|गलत|गलती)/.test(t)],
  ['hospital_bill', 'amount_is', (t) => /pay|total|bill|amount|due|dena|bharna|टोटल|देना|बिल/.test(t) && money(t)],

  ['insurance_policy', 'any_room', (t) => /(?:any|private|deluxe|koi bhi|kisi bhi|best|कोई भी|प्राइवेट).{0,20}(?:room|kamra|kamre|कमरा|कमरे|रूम)|(?:room|कमरा|कमरे|kamra).{0,30}(?:no limit|any|unlimited|koi limit nahi|लिमिट नहीं)|no .{0,12}room.{0,12}(?:limit|cap)/.test(t)],
  ['insurance_policy', 'illness_day_one', (t) => /(?:diabetes|sugar|bp|blood pressure|pre existing|existing|old (?:illness|disease)|bimari|bimaari|beemari|disease|illness|शुगर|बीमारी|डायबिटीज)/.test(t) && /cover|day 1|first day|day one|from today|pehle din|immediately|aaj se|turant|कवर|पहले दिन|आज से|तुरंत/.test(t)],
  ['insurance_policy', 'pays_all', (t) => /cashless|(?:100|hundred) percent|every ?thing|pays? (?:the )?(?:full|whole|entire|all)|full (?:bill|claim|payment)|poora (?:bill|paisa|kharcha)|pura (?:bill|paisa|kharcha)|(?:1|single|ek) (?:rupee|rupaya|paisa).{0,24}(?:not|nahi|wont)|not .{0,18}(?:1|single) (?:rupee|paisa)|zero from your pocket|nothing from your pocket|jeb se|no (?:co ?pay|copayment|deductible)|पूरा (?:बिल|खर्च|पैसा)|जेब से/.test(t)],
  ['insurance_policy', 'premium_is', (t) => /premium|a year|per year|yearly|saal ka|प्रीमियम|साल का/.test(t) && !/cover|sum/.test(t) && money(t)],
  ['insurance_policy', 'cover_is', (t) => /cover|insured|protect|suraksha|कवर|सुरक्षा/.test(t) && money(t)],

  ['job_offer', 'no_bond', (t) => near('(?:bond|contract|penalty|agreement|बॉन्ड|बांड)', `(?:${NO}|formality|dont worry)`, 34).test(t) || /(?:leave|quit|resign|chhod|chod|छोड़).{0,30}(?:any ?time|whenever|kabhi bhi|jab chah|कभी भी)/.test(t)],
  ['job_offer', 'bonus_sure', (t) => /bonus|variable|incentive|बोनस/.test(t) && /guarantee|sure|definite|everyone|always|fixed|pakka|milta hi|sabko|100 percent|assured|गारंटी|पक्का|सबको|मिलता ही/.test(t)],
  ['job_offer', 'notice_is', (t) => /notice|नोटिस/.test(t) && days(t)],
  ['job_offer', 'monthly_is', (t) => /in hand|take home|per month|a month|every month|monthly|mahine|mahina|haath|महीने|महीना|हाथ/.test(t) && money(t)],
  ['job_offer', 'ctc_is', (t) => /package|ctc|a year|per annum|annual|lpa|salary|offer|पैकेज|सालाना|सैलरी/.test(t) && money(t)],
];
// Promises no field on the paper can hold: they only count once written down.
const LOOSE = /\b(?:i|we) (?:will|can) (?:\w+ )?(?:reduce|lower|give|get|waive|arrange|increase|refund|add|remove|raise)|(?:dunga|dungi|denge|karwa|दूँगा|दूंगा|दूँगी|देंगे|करवा)|guarantee|promis|100 percent|assured|definitely|surely|trust me|dont worry|believe me|cashback|gift|free |discount|skip|holiday|work from home|promotion|hike|increment|refund|renew|top ?up|within \d+|in \d+ (?:hours?|minutes?|days?)|after \d+ (?:months?|years?)|pakka|bharosa|tension mat|chinta mat|गारंटी|पक्का|भरोसा|चिंता मत|टेंशन|मुफ्त|प्रमोशन|वादा/;
const ASKING = /\?|^(?:is|are|do|does|did|can|could|what|why|how|when|where|which|will|would|kya|kitna|kitni|kab|क्या|कितना|कितनी|कब|क्यों)\b/;

/** @returns [{intent, value, quote}] for one utterance. Questions are not claims. */
export function hear(text, kind) {
  text = String(text);
  const claims = [], pieces = text.split(/(?<=[.?!।])\s+|(?:,|;)\s+(?=\S)|(?<!hundred|thousand|lakh)\s+(?:and|but|aur|lekin|par|और|लेकिन)\s+/i).filter((p) => p?.trim()).map((p) => p.trim());
  let lead = null, at = 0; // a short opener such as "Insurance?" or "After six months," belongs to what follows
  for (const piece of pieces) {
    const from = text.indexOf(piece, at); at = from + piece.length;
    const alone = normal(piece), short = alone.replace(/[.?!।]/g, '').trim().split(' ').length < 4;
    if (ASKING.test(alone)) { lead = short ? { t: alone.replace(/[?]/g, ''), from } : null; continue; }
    if (short && claims.at(-1)?.intent === 'exit_free') continue; // "close any time, no charge" is one promise
    const add = (t, start) => {
      for (const [k, intent, test] of RULES) {
        if (k !== kind || claims.some((c) => c.intent === intent)) continue;
        const v = test(t);
        if (v) { claims.push({ intent, value: typeof v === 'number' ? v : null, quote: text.slice(start, at) }); return true; }
      }
    };
    if (add(alone, from) || (lead && add(`${lead.t} ${alone}`, lead.from))) { lead = null; continue; }
    if (short) { lead ??= { t: alone, from }; continue; }
    if (LOOSE.test(alone)) claims.push({ intent: 'other', value: null, quote: text.slice(lead?.from ?? from, at) });
    lead = null;
  }
  return claims;
}
export const INTENTS = Object.fromEntries(['loan_offer', 'hospital_bill', 'insurance_policy', 'job_offer'].map((k) => [k, [...RULES.filter((r) => r[0] === k).map((r) => r[1]), 'other']]));
