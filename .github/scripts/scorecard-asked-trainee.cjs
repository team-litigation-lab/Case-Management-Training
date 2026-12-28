// @check browser — 🏅 A trainer who opens a trainee's Scorecard gets THAT trainee's card, with the Knowledge Check they passed and the slides they reached, never another trainee's empty card
// The bug ("Knowledge check scores are not here"): Trainee Audit → 🏅 Scorecard (js/cm-audit-table.js scorecard →
// cmScorecard.only) for a trainee outside the batch picked in the Scorecard's hero (ALL.batch, kept from an earlier visit), or
// not on the Scorecards at all, silently drew the FIRST trainee shown in their place: here the trainer's own empty test
// account "Lei Atest", whose card said "Your feedback to Lei" and "📚 Slides not opened · ✍️ Knowledge Check: not taken"
// on every day, so the trainee's real scores looked lost. Checked, with a real trainee's work (no record written by hand):
//   1. the trainee signs in, opens Day 1's slides and moves through them, takes Day 1's Knowledge Check and passes it (100%);
//   2. a trainer, with another batch picked in the hero, opens that trainee from the Trainee Audit: the card is the
//      trainee's, Day 1 shows ✍️ Knowledge Check 100% and the slides reached, "what makes up this score" lists the Knowledge
//      Check Passed at 100%, and the hero shows their batch and name;
//   3. a trainee asked for who isn't scored (not approved) gets a note saying so, and no other trainee's card.
// Usage: node .github/scripts/scorecard-asked-trainee.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
const approve = (page) => page.evaluate(async () => { document.querySelectorAll('#ktLogin, .kt-modal').forEach(o => o.remove());
    const k = 'trainee:' + state.traineeId, r = await sharedGet(k); r.approved = true; await sharedSet(k, r); return state.traineeId; });
(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1366, height: 900 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);

    // the trainer's own test account: approved, nothing done, in a batch that sorts first
    await signIn(page, 'Lei', 'Atest', 'B010126');
    const other = await approve(page);
    await page.evaluate(() => logout()); await page.waitForTimeout(1200);
    // a trainee waiting for approval (not scored)
    await signIn(page, 'Lei', 'Waiting', 'B120326');
    const waiting = await page.evaluate(() => state.traineeId);
    await page.evaluate(() => logout()); await page.waitForTimeout(1200);

    // 1. the trainee: Day 1's slides, then its Knowledge Check, all right
    await signIn(page, 'Lei', 'Asked', 'B120326');
    const id = await approve(page);
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2500);
    const d1 = await page.evaluate(() => DAYS.find(d => d.cf && d.cf.n === 1).id);
    await page.evaluate((d1) => goto('day', d1), d1); await page.waitForTimeout(1000);
    for (let i = 0; i < 5; i++) { await page.evaluate(() => { if (typeof nextSlide === 'function') nextSlide(); }); await page.waitForTimeout(250); }
    await page.evaluate((d1) => finishTrainingForDay(d1), d1); await page.waitForTimeout(600);
    await page.evaluate((d1) => { const d = DAYS.find(x => x.id === d1); state.quizAnswers = {}; d.quiz.forEach((q, i) => { state.quizAnswers[i] = q.a; }); }, d1);
    await page.evaluate((d1) => window.submitQuiz(d1), d1); await page.waitForTimeout(1500);
    await page.evaluate(() => cloudSaveNow()); await page.waitForTimeout(800);
    const saved = await page.evaluate(async ([id, d1]) => { const t = await sharedGet('trainee:' + id), p = await sharedGet('progress:' + id);
        return { kc: ((t && t.dayProgress) || {})[d1], sp: (((p && p.data) || {})['slide-progress'] || {})[d1] }; }, [id, d1]);
    if (!saved.kc || saved.kc.score !== 100) fail(`the trainee's Knowledge Check should be on their record at 100%: ${JSON.stringify(saved.kc)}`);
    if (!(saved.sp >= 3)) fail(`the trainee's slides reached should be saved: ${JSON.stringify(saved.sp)}`);

    // 2. the trainer: another batch picked in the hero, then the trainee's 🏅 Scorecard from the Trainee Audit
    await page.evaluate(() => { state.isAdmin = true; state.adminData = null; delete state.adminTab; cmScorecard.refresh(); goto('admin'); });
    await page.waitForFunction((ids) => ids.every(i => (cmScorecard.rows() || []).some(r => r.id === i)), [id, other], { timeout: 30000 }).catch(() => fail('🏅 Scorecards never listed both trainees'));
    await page.evaluate(() => cmScorecard.batch('B010126')); await page.waitForTimeout(400);
    await page.evaluate((id) => cmAudit.scorecard(id), id); await page.waitForTimeout(1200);
    const dom = id.replace(/[^A-Za-z0-9_-]/g, '_');
    const C = await page.evaluate((dom) => { const name = (document.querySelector('.bs-pts .bs-pt-name') || {}).textContent || '', t = document.querySelector('#bs-fb-' + dom);
        const row = t ? [...t.querySelectorAll('tr')].find(r => /^Day 1\b/.test((r.cells[0] && r.cells[0].textContent || '').trim())) : null;
        const d1 = t && t.querySelector('details.bs-fb-day[data-day="1"]'), kc = d1 ? [...d1.querySelectorAll('.bs-why-t .bs-fb-it')].find(r => /Knowledge Check/.test(r.textContent)) : null;
        const pick = document.querySelector('.scx-tpick select'), bpick = document.querySelector('.scx-bpick select');
        return { name: name.trim(), line: row ? row.innerText.replace(/\s+/g, ' ') : '', kc: kc ? kc.innerText.replace(/\s+/g, ' ') : '', who: pick ? pick.value : '', batch: bpick ? bpick.value : '' }; }, dom);
    if (!/Lei Asked/.test(C.name)) fail(`the card should be the trainee asked for (Lei Asked), not another trainee's: "${C.name}"`);
    if (!/Knowledge Check 100%/.test(C.line)) fail(`Day 1 should show ✍️ Knowledge Check 100%: "${C.line}"`);
    if (!/Slides \d+\/\d+|Slides ✓/.test(C.line) || /Slides not opened/.test(C.line)) fail(`Day 1 should show the slides reached: "${C.line}"`);
    if (!/Passed/.test(C.kc) || !/100%/.test(C.kc)) fail(`Day 1's "what makes up this score" should list the Knowledge Check Passed at 100%: "${C.kc}"`);
    if (C.who !== id) fail(`the hero's Trainee should be the trainee asked for: "${C.who}"`);
    if (C.batch !== 'B120326') fail(`the hero's Batch should be the trainee's own batch: "${C.batch}"`);

    // 3. a trainee who isn't scored: said so, and no one else's card
    await page.evaluate((w) => cmAudit.scorecard(w), waiting); await page.waitForTimeout(800);
    const W = await page.evaluate(() => ({ cards: [...document.querySelectorAll('.bs-pts .bs-pt-name')].map(n => n.textContent.trim()), note: (document.querySelector('.scx-asked-missing') || {}).textContent || '' }));
    if (W.cards.length) fail(`a trainee not on the Scorecards should get no other trainee's card: ${JSON.stringify(W.cards)}`);
    if (!/Lei Waiting/.test(W.note) || !/approved/.test(W.note)) fail(`a trainee not on the Scorecards should get a note saying why: "${W.note}"`);

    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('🏅 A trainee opened from the Trainee Audit gets their own card (their batch brought with them), with the Knowledge Check they passed and the slides they reached; one not scored gets a note, never another trainee\'s card.');
})().catch(e => { console.error(e); process.exit(1); });
