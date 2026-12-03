// @check browser — 🗺 Roadmap in 🖥 Presenter view: a topic on another day opens its slide and the presentation goes on (the slides window follows)
// roadmapGo (index.html) used goto() for another day, and goto ends a presentation (js/cm-updates.js): a trainer presenting
// Day 3 who picked a Day 1 topic from the Roadmap lost Presenter view and the shared slides window. Checked, as a trainer
// presenting Day 3 with the slides window open: every topic and loop step on another day, and on the same day, keeps the
// presentation, puts the console on that slide, and the slides window shows the same day and slide.
// Usage: node .github/scripts/roadmap-presenter.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } }), page = await ctx.newPage();
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Pat', 'Present', 'B100926');
    await page.evaluate(() => { document.querySelectorAll('#ktLogin, .kt-modal').forEach(o => o.remove()); state.isAdmin = true;
        const d = DAYS.filter(x => x.cf)[2]; goto('day', d.id); state.dayViewMode = 'slides'; goToSlide(5); });
    const popP = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await page.evaluate(() => presenterStart());
    const pop = await popP;
    if (!pop) fail('Presenter view should open its slides window');
    else {
        await pop.waitForLoadState('load'); await page.waitForTimeout(2000);
        const rows = () => [...document.querySelectorAll('#rmModal .rmx-topic:not(:disabled), #rmModal .rmx-step:not(:disabled)')].filter(x => !/'kc'/.test(x.getAttribute('onclick') || ''));
        const picks = await page.evaluate((rowsSrc) => { const rows = eval(rowsSrc); openRoadmap(); const all = rows(), days = [...document.querySelectorAll('#rmModal .rmx-day')];
            const out = []; all.forEach((b, i) => { const di = days.indexOf(b.closest('.rmx-day')); if (!out.some(x => x.di === di) || i % 7 === 0) out.push({ i, di }); }); closeRoadmap(); return out; }, `(${rows})`);
        for (const { i, di } of picks) {
            const want = await page.evaluate(({ i, rowsSrc }) => { const rows = eval(rowsSrc); openRoadmap(); const b = rows()[i];
                const t = b.querySelector('.rmx-tt').textContent.trim(), k = Number(b.dataset.slide != null ? b.dataset.slide : (b.getAttribute('onclick').match(/(\d+)\)$/) || [])[1]);
                b.click(); return { t, k }; }, { i, rowsSrc: `(${rows})` });
            await page.waitForTimeout(900);
            const pres = await page.evaluate(() => ({ presenting: !!state.presenting, n: (DAYS.find(x => x.id === state.dayId).cf || {}).n, slide: state.lessonSlide, dayId: state.dayId }));
            const L = `Day ${di + 1} "${want.t}"`;
            if (!pres.presenting || pop.isClosed()) { fail(`${L}: picking it from the Roadmap should keep Presenter view and its slides window`); break; }
            if (pres.n !== di + 1 || pres.slide !== want.k) fail(`${L}: the console should be on Day ${di + 1}, slide ${want.k + 1}: Day ${pres.n}, slide ${pres.slide + 1}`);
            const aud = await pop.evaluate(() => ({ dayId: state.dayId, slide: state.lessonSlide }));
            if (aud.dayId !== pres.dayId || aud.slide !== pres.slide) fail(`${L}: the slides window should show the console's slide: ${JSON.stringify(aud)} vs ${JSON.stringify(pres)}`);
        }
        if (!failures.length) console.log(`checked ${picks.length} Roadmap picks across the days`);
    }
    await browser.close();
    if (failures.length) { console.log(failures.length + ' problem(s):'); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('🗺 Roadmap in Presenter view: a topic on another day, or the same day, opens its slide and the presentation and its slides window go on.');
})().catch(e => { console.error(e); process.exit(1); });
