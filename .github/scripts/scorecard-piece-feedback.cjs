// @check browser — 🏅 Scorecard card in the EA/PA layout: each day's "what makes up this score" table under it, a trainer's 💬 feedback on each piece saved to feedback:<id> and read by the trainee
// The trainee card (js/cm-scorecard.js daysTable, js/cm-batch-sheet.js dayWhyHtml) as the EA/PA course's scorecard has it:
// under each day, the full width of the card, "▸ Day N: what makes up this score": every graded piece of the day with its
// score, 🧾 Why this score · ⭐ What you did great · ❌ What was wrong · 💡 What could have been done better, open by itself
// once the day has a score. Checked:
//   1. as a trainer: Day 1 (a Knowledge Check of 90%) is open with the six columns and the Knowledge Check's row; Day 3
//      (nothing done) is shut; the hero has Batch and Trainee side by side;
//   2. the trainer types feedback under the Knowledge Check and saves it: feedback:<id>.pieces["1|✍️ Knowledge Check"] holds it,
//      and the box says it is saved; a background redraw while words are typed but not saved keeps them;
//   3. the trainee, on their own 🏅 Scorecard, reads it as "💬 From your trainer", with no box to type in. (That a trainee's own
//      write to feedback:<id> leaves the trainer's words as they were is the Worker's: feedback-pieces-guard.cjs.)
// Usage: node .github/scripts/scorecard-piece-feedback.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
const WORDS = 'Strong Day 1: re-read the intake checklist before Day 2.';
(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Fia', 'Pieces', 'B120326');
    const id = await page.evaluate(() => state.traineeId);
    // the trainee's record: approved, Day 1's Knowledge Check passed at 90%
    await page.evaluate(async () => { document.querySelectorAll('#ktLogin, .kt-modal').forEach(o => o.remove());
        const d1 = DAYS.find(d => d.cf && d.cf.n === 1), k = 'trainee:' + state.traineeId, r = await sharedGet(k), now = new Date().toISOString();
        r.approved = true; r.dayProgress = { [d1.id]: { score: 90, passed: true, done: true, date: now, history: [{ score: 90, passed: true, date: now }] } };
        await sharedSet(k, r); });
    const asTrainer = async () => { await page.evaluate(() => { state.isAdmin = true; state.adminData = null; delete state.adminTab; cmScorecard.refresh(); goto('admin'); });
        await page.waitForFunction((id) => (cmScorecard.rows() || []).some(r => r.id === id), id, { timeout: 30000 }).catch(() => fail('🏅 Scorecards never listed the trainee'));
        await page.evaluate((id) => cmScorecard.only(id), id); await page.waitForTimeout(600); };
    await asTrainer();
    const dom = id.replace(/[^A-Za-z0-9_-]/g, '_');
    const L = await page.evaluate((d) => { const t = document.querySelector('#bs-fb-' + d); if (!t) return null;
        const day = n => t.querySelector(`details.bs-fb-day[data-day="${n}"]`), d1 = day(1);
        return { d1open: !!(d1 && d1.open), d3open: !!(day(3) && day(3).open), head: d1 ? [...d1.querySelectorAll('.bs-why-t thead th')].map(h => h.textContent.trim()) : [],
            rows: d1 ? [...d1.querySelectorAll('.bs-why-t .bs-fb-it .bs-fb-n')].map(x => x.textContent.trim()) : [], boxes: d1 ? d1.querySelectorAll('.bs-pfb textarea').length : 0,
            hero: [...document.querySelectorAll('.scx-banner label')].map(l => l.textContent.trim().split(/\s/)[0]) }; }, dom);
    if (!L) fail('the trainee card has no Day scores table');
    else {
        if (!L.d1open) fail('Day 1 (scored) should open its "what makes up this score" by itself');
        if (L.d3open) fail('Day 3 (nothing scored) should start shut');
        if (L.head.join('|') !== 'Activity|Score|🧾 Why this score|⭐ What you did great|❌ What was wrong|💡 What could have been done better') fail(`the day's table columns: ${L.head.join(' | ')}`);
        if (!L.rows.some(x => /Knowledge Check/.test(x))) fail(`Day 1 should list its Knowledge Check: ${JSON.stringify(L.rows)}`);
        if (!L.boxes) fail('a trainer should have a 💬 feedback box under each piece');
        if (!(L.hero.includes('Batch') && L.hero.includes('Trainee'))) fail(`the hero should have Batch and Trainee side by side: ${JSON.stringify(L.hero)}`);
    }
    // 2. a background redraw keeps words not yet saved; then the trainer saves them
    const box = `#bs-fb-${dom} details.bs-fb-day[data-day="1"] .bs-pfb`;
    // (found by its own data-k each time, not by a mark put on it here: the Scorecard redraws itself in the background, and a
    // box redrawn while still empty would lose such a mark)
    const kc = `${box}[data-k*="Knowledge Check"]`;
    const kcBox = await page.evaluate((s) => !!document.querySelector(s), kc);
    if (!kcBox) fail('no feedback box under the Knowledge Check');
    else {
        await page.fill(`${kc} textarea`, WORDS);
        await page.evaluate(() => document.activeElement && document.activeElement.blur());
        await page.evaluate(() => cmScorecard.reload()); await page.waitForTimeout(500);
        const kept = await page.evaluate((s) => { const t = document.querySelector(s + ' textarea'); return t ? t.value : null; }, kc);
        if (kept !== WORDS) fail(`a background redraw should keep feedback typed but not saved: "${kept}"`);
        await page.click(`${kc} button`); await page.waitForTimeout(1200);
        const st = await page.textContent(`${kc} .bs-pfb-st`).catch(() => '');
        if (!/Saved/.test(st)) fail(`the box should say the feedback is saved: "${st}"`);
        const rec = await page.evaluate(async (id) => (await sharedGet('feedback:' + id)) || {}, id);
        if (!rec.pieces || !rec.pieces['1|✍️ Knowledge Check'] || rec.pieces['1|✍️ Knowledge Check'].text !== WORDS) fail(`feedback:<id>.pieces should hold the words: ${JSON.stringify(rec.pieces)}`);
    }
    // 3. the trainee reads it, and their own write to feedback:<id> leaves it be
    await page.evaluate(() => { state.isAdmin = false; state.adminPreview = false; goto('scorecard'); });
    await page.waitForFunction((w) => document.body.innerText.includes(w), WORDS, { timeout: 20000 }).catch(() => fail("the trainee's 🏅 Scorecard should show the trainer's feedback"));
    const T = await page.evaluate(() => ({ from: [...document.querySelectorAll('.bs-pfb-read b')].map(b => b.textContent), boxes: document.querySelectorAll('.bs-pfb textarea').length }));
    if (!T.from.some(x => /From your trainer/.test(x))) fail(`the trainee should read it as "💬 From your trainer": ${JSON.stringify(T.from)}`);
    if (T.boxes) fail('the trainee should have no feedback box to type in');
    await browser.close();
    if (failures.length) { console.log(failures.length + ' problem(s):'); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('🏅 Scorecard card in the EA/PA layout: each day\'s graded work under it (open once scored), the trainer\'s feedback on a piece saved to feedback:<id> and read by the trainee, kept through a redraw.');
})().catch(e => { console.error(e); process.exit(1); });
