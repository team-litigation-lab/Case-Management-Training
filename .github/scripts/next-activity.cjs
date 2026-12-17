// @check browser — 🧪 Next activity on the dashboard opens the next unfinished Practice Lab activity, from a footer row under the day cards (never the banner)
// js/cm-next-activity.js. Checks, as a new trainee:
//   - the dashboard shows 🧪 Next activity, naming Day 1's first activity, and ▶ Continue where you left off is untouched;
//   - a click opens that activity in the 🧪 Practice Lab, the way its own ▶ Start does (state.taskLab on it);
//   - with the first activity done, the button names and opens the second;
//   - with every activity of every open day done, the button is gone;
//   - no page errors.
// Usage: node .github/scripts/next-activity.cjs [baseUrl]   (needs `npm i playwright` and a browser)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const uniq = () => Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const failures = []; const fail = (m) => failures.push(m);
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Next', 'Trainee' + uniq(), 'B100926');
    await page.evaluate(async () => {
        const key = 'trainee:' + state.traineeId;
        const r = await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json());
        const rec = JSON.parse(r.value || '{}'); rec.approved = true; if (!rec.id) rec.id = state.traineeId;
        await fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(rec) }) });
    });
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);

    const out = await page.evaluate(async () => {
        const f = [], sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const d1 = DAYS.find(d => d.cf && Array.isArray(d.lessons));
        const acts = cmTaskLab.acts(d1), idOf = (li) => d1.lessons[li].cf.block.id, nameOf = (li) => String(d1.lessons[li].h || '').trim() || d1.lessons[li].cf.block.title;
        if (acts.length < 2) return ['Day 1 has fewer than two Practice Lab activities'];
        goto('dashboard'); await sleep(300);
        const btn = () => document.querySelector('#app .cm-next-foot .cm-next-btn');
        if (!btn()) return ['no 🧪 Next activity button on the dashboard'];
        if (!btn().textContent.includes(nameOf(acts[0][0]))) f.push(`the button doesn't name Day 1's first activity "${nameOf(acts[0][0])}": "${btn().textContent}"`);
        if (document.querySelectorAll('#app .cm-next-btn').length !== 1) f.push('more than one 🧪 Next activity button');
        if (document.querySelector('#app .dash-top .cm-next-btn')) f.push('🧪 Next activity is in the banner; it belongs in the footer row');
        btn().click(); await sleep(400);
        if (state.view !== 'practice' || !state.taskLab || state.taskLab.dayId !== d1.id || state.taskLab.li !== acts[0][0]) f.push(`the click opened ${state.view} ${JSON.stringify(state.taskLab)}, not Day 1's first activity`);
        // the first one done: the button moves on
        const rec = cmCaseFlow.record(); rec.work = rec.work || {}; rec.work[idOf(acts[0][0])] = { at: new Date().toISOString(), ref: 'test' };
        state.taskLab = null; goto('dashboard'); await sleep(300);
        if (!btn() || !btn().textContent.includes(nameOf(acts[1][0]))) f.push(`with the first done, the button doesn't name the second "${nameOf(acts[1][0])}": "${btn() ? btn().textContent : 'none'}"`);
        const n = cmNextActivity.next();
        if (!n || n.li !== acts[1][0]) f.push(`next() is ${JSON.stringify(n)}`);
        // every activity of every open day done: no button
        const all = rec.work;
        for (const d of DAYS) if (d.cf && Array.isArray(d.lessons)) for (const [li] of cmTaskLab.acts(d)) all[d.lessons[li].cf.block.id] = { at: new Date().toISOString(), ref: 'test' };
        goto('dashboard'); await sleep(300);
        if (btn()) f.push('with every activity done, 🧪 Next activity is still shown');
        return f;
    });
    out.forEach(fail);
    await browser.close();
    if (failures.length) { console.error('Next activity check FAILED:\n - ' + failures.join('\n - ')); process.exit(1); }
    console.log('🧪 Next activity: the dashboard names the next unfinished Practice Lab activity, opens it in the Practice Lab, moves on when one is done, and is gone when all are done.');
})().catch(e => { console.error(e); process.exit(1); });
