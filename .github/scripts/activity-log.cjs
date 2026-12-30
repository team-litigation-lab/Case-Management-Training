// @check browser — 🧾 Activity log: what a trainee opened, submitted and had graded on a training day, and why one doesn't count
// js/cm-activity-log.js. "I need a whole summary of what they did on a specific training day." Checks:
// 1. the recorder, on a trainee's page: opening an activity, handing it in and a grade that doesn't come back are kept on
//    their progress with times, and reach the server with it; reopening it at once adds no second line; a trainer's page records nothing;
// 2. where an activity stands: not opened, opened and not submitted, submitted and not graded, graded; each with why;
// 3. the trainer: the Trainee Audit's button opens the trainee on the training day worked last: the day in short, "Does it
//    count?", the feed of that day only; another day, everyone, problems only; Download and Copy hold what is shown;
// 4. text is escaped, a formula in the CSV is kept as text, Escape closes it, and it fits a phone.
// Usage: node .github/scripts/activity-log.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/', SHOT = process.env.ALOG_SHOT || '';
const failures = []; const fail = m => failures.push(m), ok = (c, m, v) => { if (!c) fail(m + (v === undefined ? '' : ': ' + JSON.stringify(v))); };
const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]), H = 3600000;
// The sample session (5.2 to 3 hours ago) stays inside one calendar day: run in the first hours after midnight, it is put on
// the evening before, or its sign-out falls on the next day and the feed rightly leaves it out.
const NOW = Date.now() - (new Date().getHours() < 6 ? 6 * H : 0), ago = h => new Date(NOW - h * H).toISOString();
const ID = `ina-log-${tag}--x`, ID2 = `ben-log-${tag}--x`, BATCH = 'AL' + tag.toUpperCase();
const DATA = {
    'activity-log': [{ at: ago(5.2), k: 'in' }, { at: ago(5), to: ago(4.5), k: 'act', b: 'd4m2-arbcal' }, { at: ago(4.4), k: 'act', b: 'd4m2-a1' }, { at: ago(4), k: 'hand', b: 'd4m2-a1' }, { at: ago(3.99), k: 'fail', b: 'd4m2-a1', x: 'the grader took too long to answer' }, { at: ago(3), k: 'out' }, { at: ago(30), k: 'act', b: 'd1m1-open' }],
    'cf-ai-grades': { v: 1, blocks: { 'd4m2-a1': { tries: 0, failed: { at: ago(3.99), why: 'the grader took too long to answer' } }, 'd4m4-a2': { tries: 1, score: 88, at: ago(3.5) }, 'd1m1-open': { tries: 1, score: 91, at: ago(29) } } },
    'work-log': [{ kind: 'lab', dayId: 14, label: 'Day 14 · Case Flow Day 4 · Bottleneck Resolution Simulation — Skill Building', score: 88, gaps: ['=1+1 <img src=x onerror=window.__x=1>'], at: ago(3.5) }]
};
(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Lia', 'Trail' + tag, 'B111226');
    await page.waitForFunction(() => window.cmActivityLog && state.traineeId && cmActivityLog.events().some(e => e.k === 'in'), null, { timeout: 15000 }).catch(() => fail('signing in was not recorded'));

    // ---- 1. the recorder
    const at = await page.evaluate(() => { const d = DAYS.find(x => x.cf && x.cf.n === 1); const i = d.lessons.findIndex(l => l.cf && l.cf.block.id === 'd1m1-open'); return { d: d.id, s: buildDaySlides(d).findIndex(s => s.type === 'topic' && s.lessonIndex === i) }; });
    const show = async (view) => page.evaluate(({ at, view }) => { state.view = view; state.dayId = at.d; state.dayViewMode = 'slides'; state.slideIndex = state.slideIndex || {}; const L = DAYS.find(x => x.id === at.d).lessons.find(l => l.cf && l.cf.block.id === 'd1m1-open');
        if (view === 'day') renderLessonCard(L, 0, DAYS.find(x => x.id === at.d), '', 1); afterRender(); }, { at, view });
    await show('day'); await show('dashboard'); await show('day');
    const ev = await page.evaluate(() => cmActivityLog.events());
    ok(ev.filter(e => e.k === 'act' && e.b === 'd1m1-open').length === 1, 'opening an activity, and again at once, is one line', ev);
    await page.evaluate(async () => { window.runRubricEvaluation = async () => { throw new Error('timed out'); }; runRubricEvaluation = window.runRubricEvaluation; CMAIGrader.handIn('d1m1-open', { open: ['Log the note'] }); });
    await page.waitForFunction(() => cmActivityLog.events().some(e => e.k === 'fail'), null, { timeout: 10000 }).catch(() => fail('a grade that did not come back was not recorded'));
    const ev2 = await page.evaluate(() => cmActivityLog.events());
    ok(ev2.filter(e => e.k === 'hand' && e.b === 'd1m1-open' && e.n === 1).length === 1, 'a hand-in is recorded once, with its open tasks', ev2);
    const saved = await page.evaluate(async () => { await cloudSaveNow(); const p = await sharedGet('progress:' + state.traineeId); return p && p.data['activity-log']; });
    ok(Array.isArray(saved) && saved.some(e => e.k === 'hand') && saved.some(e => e.k === 'act'), 'the log is not on the saved progress', saved);
    const me = await page.evaluate(() => { cmActivityLog.open(); const o = !!document.getElementById('cmActLog'); return o; });
    ok(!me, 'a trainee can open the trainers\' log');

    // ---- 2. where an activity stands
    const st = await page.evaluate(D => Object.fromEntries(cmActivityLog.standing(D).map(a => [a.id, a])), DATA);
    ok(st['d4m2-arbcal'].st === 'open' && /never submitted/.test(st['d4m2-arbcal'].why) && /CMS/.test(st['d4m2-arbcal'].why), 'opened, not submitted', st['d4m2-arbcal']);
    ok(st['d4m2-a1'].st === 'fail' && /too long/.test(st['d4m2-a1'].why), 'submitted, not graded', st['d4m2-a1']);
    ok(st['d4m4-a2'].st === 'ok' && st['d4m3-a1'].st === 'none', 'graded and not opened', [st['d4m4-a2'], st['d4m3-a1']]);

    // ---- 3. the trainer
    const p2 = await browser.newPage({ viewport: { width: 1366, height: 768 } });
    p2.on('pageerror', e => fail(`trainer page error: ${e.message}`));
    await p2.context().clearCookies();
    await p2.goto(BASE, { waitUntil: 'load' }); await p2.waitForTimeout(800);
    await p2.evaluate(async ({ ID, ID2, BATCH, DATA }) => {
        for (const [id, name, data] of [[ID, 'Ina Log', DATA], [ID2, 'Ben Log', {}]]) { await sharedSet('trainee:' + id, { id, name, batch: BATCH, approved: true, lastActive: new Date().toISOString(), dayProgress: name === 'Ina Log' ? { 14: { score: 60, done: false } } : {} }); await sharedSet('progress:' + id, { traineeId: id, savedAt: new Date().toISOString(), data }); }
        const o = document.getElementById('ktLogin'); if (o) o.remove(); state.traineeId = ''; state.isAdmin = true; state.adminData = null; state.adminTab = 'traineeaudit'; goto('admin'); render();
    }, { ID, ID2, BATCH, DATA });
    await p2.waitForSelector('#adminRowsWrap .at-table', { timeout: 15000 });
    await p2.selectOption('#atBatch', BATCH); await p2.waitForSelector(`.at-row[data-id="${ID}"] .at-log`);
    await p2.waitForFunction(id => state.auditExtra && state.auditExtra[id], ID);
    await p2.click(`.at-row[data-id="${ID}"] .at-log`); await p2.waitForSelector('#cmActLog .alg-sum');
    const read = () => p2.evaluate(() => ({ day: document.getElementById('algDay').value, sum: (document.querySelector('.alg-sum') || {}).innerText || '', rows: Object.fromEntries([...document.querySelectorAll('.alg-day tbody tr')].map(r => [r.dataset.b, r.innerText])), feed: [...document.querySelectorAll('.alg-e')].map(e => e.innerText.replace(/\s+/g, ' ')), min: Math.min(...[...document.querySelectorAll('.alg *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())).map(e => parseFloat(getComputedStyle(e).fontSize))) }));
    let v = await read();
    ok(v.day === '4', 'opens on the training day worked last', v.day);
    ok(/60%, not passed/.test(v.sum) && /1 of 6 graded; 2 started, no grade; 3 not opened/.test(v.sum), 'the day in short', v.sum);
    ok(/Opened, not submitted/.test(v.rows['d4m2-arbcal']) && !v.rows['d1m1-open'], 'the day\'s activities only', v.rows);
    ok(v.feed.some(f => /Opened: Calendaring the Arbitration/.test(f) && / to /.test(f)) && v.feed.some(f => /Signed out/.test(f)) && !v.feed.some(f => /Opening John Doe/.test(f)), 'the feed holds that day only', v.feed);
    ok(v.feed.filter(f => /Bottleneck/.test(f)).length === 1 && v.feed.filter(f => /not graded/.test(f)).length === 1, 'nothing is listed twice', v.feed);
    ok(v.min >= 14, 'text under 14px', v.min); ok(!(await p2.evaluate(() => window.__x)), 'a trainee\'s text ran as HTML');
    if (SHOT) await p2.screenshot({ path: SHOT });
    const txt = await p2.evaluate(id => { const r = state.adminData.find(x => x.id === id); return cmActivityLog.summaryText(r, state.auditExtra[id], 4); }, ID);
    ok(/^Ina Log: Case Flow Day 4\n/.test(txt) && /Calendaring the Arbitration.*Opened, not submitted/.test(txt) && !/Opening John Doe/.test(txt), 'the copied summary', txt);
    const csv = await p2.evaluate(() => cmActivityLog.csvText());
    ok(csv.split('\r\n').length === v.feed.length + 1 && !/(^|,)"?=/m.test(csv), 'the CSV holds the lines shown, and no formula', csv);
    await p2.selectOption('#algWhat', 'bad'); v = await read(); ok(v.feed.length === 1 && /not graded/.test(v.feed[0]), 'problems only', v.feed); await p2.selectOption('#algWhat', 'all');
    await p2.selectOption('#algDay', '1'); v = await read(); ok(!!v.rows['d1m1-open'] && !v.feed.some(f => /Arbitration/.test(f)), 'another training day', v.feed);
    await p2.selectOption('#algDay', '4'); await p2.selectOption('#algWho', '');
    const all = await p2.evaluate(ids => ids.map(id => (document.querySelector(`.alg-all tr[data-id="${id}"]`) || {}).innerText || ''), [ID, ID2]);
    ok(/60%, not passed\s+1 of 6\s+1\s+1/.test(all[0]) && /Nothing yet/.test(all[1]) && /0 of 6/.test(all[1]), 'everyone on Day 4', all);
    if (SHOT) await p2.screenshot({ path: SHOT.replace('.png', '-all.png') });
    await p2.selectOption('#algWho', ID); await p2.setViewportSize({ width: 390, height: 800 });
    const w = await p2.evaluate(() => { const b = document.querySelector('.alg-body'); return [b.scrollWidth, b.clientWidth]; }); ok(w[0] <= w[1] + 1, 'scrolls sideways on a phone', w);
    if (SHOT) await p2.screenshot({ path: SHOT.replace('.png', '-phone.png') });
    await p2.keyboard.press('Escape'); ok(!(await p2.locator('#cmActLog').count()), 'Escape does not close it');
    ok(!(await p2.evaluate(() => cmActivityLog.events().length)), 'a trainer\'s page records nothing');
    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('🧾 Activity log: opened, submitted and not-graded work is recorded with times; a trainer reads one training day in short, why each activity counts or not, and everything done. All good.');
})().catch(e => { console.error(e); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); });
