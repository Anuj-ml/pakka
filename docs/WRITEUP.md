# Pakka?: write-up
**Problem.** People sign because of what they are told, not what is printed. The reader of the small print is rarely in the room. Document apps help after the pitch; the harm happens during it.

**Product.** Pakka listens to the sales talk and checks each promise against the paper, live, in English, Hindi and Hinglish. What they say is jotted on a notepad, the matching line on the paper is circled in pen, and the promise is stamped. It then offers the question to ask and prints a promise sheet for the seller to sign.

**How it works**
1. Patram 1.5 reads the page with one fixed prompt (`engine/prompt.js`), copying what is printed and never calculating. Nothing else reads the paper.
2. Speech becomes text: Whisper on this computer or on Groq, or the browser's service.
3. `engine/hear.js` finds claims and their numbers, including spoken ones ("ek lakh", "पाँच लाख"). A connected language model may add claims the rules missed. It never sees the paper or gives a verdict.
4. `engine/pakka.js` compares claim and fact. A loan's true yearly rate is solved from the money received and the instalments. If a fact was not read, the answer is "not written", never "not pakka".

**Results.** `npm run eval` prints them all.
- Reading: 40 unseen papers, 661 facts. Patram 99.8% right, none misread, one left blank. Tesseract with patterns: 63.7%.
- Judging: 410 promise lines on those papers. 95.1% right on the first run. We fixed the five kinds of miss (one was a wrong label of ours), so today's 100% on the same lines is not an unseen score. False alarms on 80 harmless lines: 0.
- Real audio: all 40 practice recordings (33 English, 7 Hindi) through offline Whisper small on a laptop CPU, `node tools/ear-check.mjs`. 39 of 40 get the same verdict as the script, after we fixed two English misses found on the way. The remaining miss is Hindi: Whisper misspelt "प्रतिशत". About 3 to 5 seconds a line.

**What this does not prove.** The papers are invented and share eight layouts. We wrote the promise lines ourselves. The practice voices are synthetic and the room was silent; accents, noise and people talking over each other will lower the score. The launch film shows the app playing its practice pitches, where the words come from the script, not from a live microphone. The insurance estimate applies the room limit to the whole bill, which real policies soften. Pakka does arithmetic, not legal or medical advice.

**Per field.** Patram read every value of every field right except one: the amount disbursed on one loan offer (9 of 10), which it left blank. `npm run eval` prints the table for all 36 fields. Hospital bill lines: name, date, quantity, rate and amount all correct (68 or 69 of each). OCR got 27 to 30 of them.

**Speed, cost, quantisation.** In BharatGen's Playground, Extract read 45 pages in 15.8 s (about 171 pages a minute; GPU not disclosed). Response time on our own GPU, cost per 1,000 pages and the effect of quantisation are **not measured**: `patram/patram_gpu.ipynb` measures them on a stated GPU but has not been run.

**Privacy.** The server listens on this computer only, stores no audio and no papers, and keeps keys out of the browser. With Groq or the browser's speech service, audio leaves the device; the screen says which is in use. The app asks users to tell people it is listening.

**Links.** Code: https://github.com/Anuj-ml/pakka . Live demo: https://anuj-ml.github.io/pakka/app/ . The demo has no server, so reading your own paper goes through BharatGen's Playground by hand, and live listening uses the browser's speech service.
