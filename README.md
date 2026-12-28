# Pakka?

**Live app:** https://anuj-ml-pakka.hf.space/app/ (Patram 1.5 reads your own paper there; the free GPU allows a few pages per visitor per day).
Is what they're saying actually in the paper? Before you sign for a loan, a policy or a job, leave your phone on the table. Pakka listens to the person selling it and looks up each promise in the paper you were given.

> "There are no hidden charges, I promise." **Not pakka.** ₹9,240 is cut before the money reaches you.

Patram 1.5 reads the paper, small print included. Speech recognition hears the talk. Tested code compares the two. No chatbot decides who is right.

## Run (Node 22 or newer, no packages)
```
npm start       # http://localhost:4340
npm test
npm run eval    # every number below
```
Copy `.env.example` to `.env` for live services. All are optional, and the app says what is connected.

| Line | Gives you |
|---|---|
| `GROQ_API_KEY` | Fast speech to text, and a second pair of ears for unusual phrasing |
| `OPENROUTER_API_KEY` | The second pair of ears only |
| `EAR_URL` | Offline speech to text: `pip install -r voice/requirements.txt`, then `python voice/ear.py <folder for the model>` |
| `PATRAM_URL`, `PATRAM_KEY` | Live reading of new papers: run `patram/server.py` on a GPU |

With none of these, the practice pitches, typed promises and the browser's own speech service still work.

## Four answers
**Pakka**: the paper agrees. **Half true**: printed, but it hides something. **Not pakka**: the paper disagrees. **Not written**: it only counts once they write it down. At the end you get a promise sheet for them to sign.

## Results
| | |
|---|---|
| Printed facts Patram 1.5 read right (40 unseen papers, 661 facts) | 99.8%, none misread. OCR: 63.7% |
| Spoken promises judged right, first run (410 typed lines, three languages) | 95.1%. After fixing the misses: 100% on the same lines |
| False alarms on 80 harmless lines | 0 |

See `docs/WRITEUP.md` for what these do not prove.

## Layout
`engine/hear.js` speech to claims. `engine/pakka.js` the verdict. `engine/truth.js` the maths. `app/` the screens. `tools/papers.mjs` makes the 40 test papers, `tools/samples.mjs` the five practice papers. `serve.mjs` keeps the keys.
MIT. Fonts: Khand, Mukta and Kalam (SIL Open Font License). PDF reading: pdf.js (Apache 2.0, in `app/vendor`). Practice voices: Kokoro (Apache 2.0). All people, companies and papers are invented.
