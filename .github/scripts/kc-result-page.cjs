// @check browser — The Knowledge Check's result page keeps its Answer Review, and has 🔁 Retake once a trainer has reset the check
// The result page (End of Module) of a Case Flow day's Knowledge Check, js/cm-kc-once.js:
//   1. a trainee gets 13 of 20: the page says "in the review below", and the review (20 questions, their own picks) is there;
//      the score seal and the Takeaways box aren't squeezed (no word or number broken in two), at a phone's width too;
//   2. it is still there after the page is drawn again (a save, a trainer's change), and once only;
//   3. 👁 Review Score on the day card opens the result with the review too, never with another day's picks;
//   4. with no reset there is no Retake on the page ("One attempt only");
//   5. a trainer resets the check while the page is open: it says so, the lock gives way to 🔁 Retake the Knowledge Check,
//      and "can't be taken again" is gone; the button opens a fresh check;
//   6. the new attempt (8 of 20) shows its own picks, the best score stays, and the page is locked again.
// Usage: node .github/scripts/kc-result-page.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await sleep(800);
    await signIn(page, 'Rhea', 'Result' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]), 'B100926');
    await page.evaluate(async () => { const key = 'trainee:' + state.traineeId, post = (u, x) => fetch(u, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(x) }).then(r => r.json());
        const rec = JSON.parse((await post('/api/storage/get', { key })).value || '{}'); rec.approved = true; await post('/api/storage/set', { key, value: JSON.stringify(rec) }); });
    await page.reload({ waitUntil: 'load' }); await sleep(1500);
    const [d1, d2] = await page.evaluate(() => DAYS.filter(d => d.cf).slice(0, 2).map(d => d.id));
    const take = async (id, right) => {
        await page.evaluate((id) => { finishTrainingForDay(id); }, id); await sleep(500);
        await page.evaluate(([id, right]) => { const d = DAYS.find(x => x.id === id); state.quizAnswers = {}; d.quiz.forEach((q, i) => { state.quizAnswers[i] = i < right ? q.a : (q.a + 1) % q.opts.length; }); }, [id, right]);
        await page.evaluate((id) => window.submitQuiz(id), id); await sleep(1500);
    };
    const see = () => page.evaluate(() => { const box = document.querySelector('.cf-kc-result'), fb = document.getElementById('answerFeedback'), text = box ? box.innerText : '';
        return { result: !!box, below: /in the review below/.test(text), heads: fb ? fb.querySelectorAll('h2').length : 0, cards: fb ? fb.querySelectorAll('.cf-ans').length : 0, right: fb ? fb.querySelectorAll('.cf-ans.ok').length : 0,
            again: [...document.querySelectorAll('.cf-kc-result .kc-again')].map(b => b.textContent.trim()), once: /One attempt only/.test(text), cant: /can't be taken again/.test(text), reset: /Your trainer reset this check/.test(text), of: (text.match(/(\d+) \/ 20 correct/) || [])[1] }; });
    const redraw = async () => { await page.evaluate(() => render()); await sleep(250); };

    // 1. the result, right after the check
    await take(d1, 20); await take(d2, 13);
    let r = await see();
    if (!r.result || !r.below || r.cards !== 20 || r.right !== 13) fail(`after the check the review should hold the 20 questions, 13 right: ${JSON.stringify(r)}`);
    // …and nothing in it is squeezed: the seal keeps its size, "Takeaways" and its % stay on one line, down to a phone's width
    for (const [w, h] of [[390, 844], [800, 900], [1366, 768]]) { await page.setViewportSize({ width: w, height: h }); await sleep(250);
        const b = await page.evaluate(() => { const lines = el => { const x = document.createRange(); x.selectNodeContents(el); return new Set([...x.getClientRects()].map(q => Math.round(q.top))).size; }, t = document.querySelector('.cf-kcr-take'), seal = document.querySelector('.cf-kcr-score > svg'); return { word: lines(t.querySelector('span')), pct: lines(t.querySelector('b')), seal: seal ? Math.round(seal.getBoundingClientRect().width) : 0, over: document.documentElement.scrollWidth - innerWidth }; });
        if (b.word !== 1 || b.pct !== 1 || b.seal < 70 || b.over > 0) fail(`at ${w} the seal or the Takeaways box is squeezed: ${JSON.stringify(b)}`); }
    // 2. drawn again
    for (let i = 0; i < 2; i++) { await redraw(); r = await see(); if (r.cards !== 20 || r.right !== 13 || r.heads !== 1) fail(`drawn again, the page should keep its review (20 questions, 13 right, once): ${JSON.stringify(r)}`); }
    // 4. no reset yet
    if (!r.once || !r.cant || r.again.length) fail(`with no reset the page should say One attempt only, with no Retake: ${JSON.stringify(r)}`);
    // 3. 👁 Review Score, on each day's card: that day's picks
    for (const [id, right] of [[d1, 20], [d2, 13]]) {
        await page.evaluate(() => { goto('dashboard'); render(); }); await sleep(300);
        await page.evaluate((id) => { [...document.querySelectorAll(`#module-${id} button`)].find(b => /Review Score/.test(b.textContent)).click(); }, id); await sleep(400);
        r = await see(); if (!r.result || r.cards !== 20 || r.right !== right || r.of !== String(right)) fail(`👁 Review Score should open the result with that day's review (${right} right): ${JSON.stringify(r)}`);
    }
    // 5. the trainer resets it (the Worker's own route, as the trainer's button does), while the page is open
    const tid = await page.evaluate(() => state.traineeId), ac = await browser.newContext(), ap = await ac.newPage(); ap.on('dialog', d => d.accept());
    await ap.goto(BASE, { waitUntil: 'load' }); await sleep(900);
    await ap.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove(); state.isAdmin = true; });
    await ap.evaluate(([tid, id]) => cmKcReset.reset(tid, id), [tid, d2]); await sleep(600);
    await page.evaluate(async () => { await cmKcReset.load(); render(); }); await sleep(300);   // (the page does this by itself once a minute)
    r = await see();
    if (r.again.length !== 1 || !/Retake the Knowledge Check/.test(r.again[0] || '') || !r.reset || r.once || r.cant) fail(`after the reset the page should say so and have one 🔁 Retake the Knowledge Check: ${JSON.stringify(r)}`);
    if (r.cards !== 20 || r.right !== 13) fail(`after the reset the review should still be there: ${JSON.stringify(r)}`);
    await page.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove(); });
    if (r.again.length) await page.click('.kc-again', { timeout: 5000 }).catch(e => fail(`🔁 Retake can't be pressed: ${String(e.message).split('\n')[0]}`)); await sleep(700);
    const fresh = await page.evaluate(() => ({ mode: state.dayViewMode, submitted: state.quizSubmitted, day: state.dayId, result: !!document.querySelector('.cf-kc-result'), picks: Object.keys(state.quizAnswers || {}).length }));
    if (fresh.mode !== 'knowledgeCheck' || fresh.submitted || fresh.result || fresh.day !== d2 || fresh.picks) fail(`🔁 Retake should open a fresh check of that day: ${JSON.stringify(fresh)}`);
    // 6. the new attempt, lower: its own picks here, the best score kept, locked again
    await take(d2, 8); await redraw(); r = await see();
    if (r.of !== '8' || r.right !== 8 || r.cards !== 20) fail(`the new attempt's page should show its own picks (8 right): ${JSON.stringify(r)}`);
    if (r.again.length || !r.once) fail(`once the reset is used the page should be locked again: ${JSON.stringify(r)}`);
    const best = await page.evaluate((id) => state.progress[id].score, d2); if (best !== 65) fail(`the best score should stay 65%: ${best}`);
    await page.evaluate((id) => reviewMyScore(id), d2); await sleep(400); r = await see();
    if (r.of !== '13' || r.right !== 13) fail(`👁 Review Score should show the recorded (best) attempt with its own picks (13 right): ${JSON.stringify(r)}`);

    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log("The result page keeps its Answer Review when it is drawn again and when it is opened with 👁 Review Score (that day's own picks); once a trainer has reset the check it says so and 🔁 Retake the Knowledge Check opens the one new attempt.");
    console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
