// @check browser — 📄 Case Output Summary (js/cm-case-output.js): the button right after 📐 Feedback Rubric in 🏅 Scorecard opens each trainee's case output by day (the 🗂 CMS file % and core items missing, documents filed, Backup Drive, activities, action plans) with the Scorecard's own numbers, 🗂 View <Case ID> in CaseWorX, escaped, searchable, a CSV, trainers only, fitting 1366×768
// Three trainees are put on the server (Ann with graded work on Days 1–2 and her John Doe file read from the CMS; "Ben <b>…"
// whose name and the CMS read carry markup, with no case in the CMS; Cy with nothing), /api/cms-file's reportAll is stubbed,
// and the page is read as the trainer sees it:
//   1. 🏅 Scorecard's tabs are 🏅 Scorecards, 🏆 Rankings & Progress Report, 📐 Feedback Rubric, then 📄 Case Output Summary,
//      which opens the page (its own navy banner);
//   2. each trainee's card: every day's 🗂 CMS file %, documents filed / due, Backup Drive %, activities and action plans are
//      exactly cmCmsFile.compute and cmScorecard.dayItems of the Scorecard's own rows; Ann's Day 1 is 33% (core items only:
//      10 of 30 points, the 5-point optional item not counted) with "Date of Loss entered" and the parties item listed missing;
//      her CMS line has the Case ID, client and saved date; a day not reached says so;
//   3. 🗂 View LSH-… in CaseWorX calls openTool('cms', 'tab', 'traineeCase=LSH-…') with Ann's Case ID; Ben (no case) and Cy (not
//      read) have no link, "No case in CaseWorX yet"; 🏅 Open scorecard card opens Ann's card;
//   4. markup in a name or an item is shown as text, never run; 🔍 search filters the cards; ⬇ Download CSV is a row per
//      trainee per day;
//   6. a trainer's Scorecard card has 📄 Case Output Summary right beside 📐 Open the Feedback Rubric, opening that trainee's
//      summary alone (Show every trainee brings the rest back); a trainee's own card (🏅 My Performance) never has it;
//   5. a trainee never gets the tab; at 1366×768 the page doesn't scroll sideways and its type is bold and at least 16px.
// SHOT=<file.png> saves a screenshot of the page (and <file>-card.png of the card's button).
// Usage: node .github/scripts/case-output-summary.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const CSV = require('./csv-sections.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const SHOT = process.env.SHOT || '';
const failures = []; const fail = (m) => failures.push(m);
const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
const BATCH = 'CO' + tag.toUpperCase();
const ANN = `ann-out-${tag}--co`, BEN = `ben-out-${tag}--co`, CY = `cy-out-${tag}--co`;
const BEN_NAME = 'Ben <b>Bold</b> & "Co"', XSS = '<img src=x onerror="window.__cosXss=1">';
const CASE = 'LSH-2026-MVA-000321';

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    const now = new Date().toISOString();
    const READ = {
        [ANN]: { key: ANN, status: 'graded', caseId: CASE, clientName: 'John Doe', updatedAt: '2026-12-20T15:00:00Z', at: now, readAt: now,
            days: [{ n: 1, closed: false, items: [
                { area: 'open', name: 'Client recorded as John Doe', pts: 10, pct: 100, note: 'Client: John Doe' },
                { area: 'open', name: 'Date of Loss entered', pts: 10, pct: 0, note: 'No Date of Loss' },
                { area: 'parties', name: `Robert Smith listed as the adverse party ${XSS}`, pts: 10, pct: null, pending: true, note: 'Still to do' },
                { area: 'parties', name: 'Adverse party phone number', pts: 5, pct: 0, optional: true, note: 'tip' }] }] },
        [BEN]: { key: BEN, status: 'no-case', at: now, username: 'ben<i>' }
    };
    await page.route('**/api/cms-file', async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
        if (b.action === 'reportAll') return route.fulfill({ json: { results: READ, run: { ok: true, at: now } } });
        if (b.action === 'mine') return route.fulfill({ json: { result: null } });
        return route.fulfill({ json: {} }); });
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Otto', 'Output' + tag, 'B100926');   // (a batch the sign-in knows; the three trainees are put in BATCH)

    // 5a. as a trainee: no Admin, no tab, and the page draws nothing
    await page.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove(); goto('admin'); render(); }); await page.waitForTimeout(300);
    const tr = await page.evaluate(() => ({ view: state.view, pills: document.querySelectorAll('.cmsh-sec').length, tab: !!document.querySelector('[onclick*="caseoutput"]'),
        page: window.cmCaseOutput ? cmCaseOutput.pageHtml() : 'missing' }));
    if (tr.page === 'missing') fail('js/cm-case-output.js is not loaded');
    if (tr.pills || tr.tab) fail(`a trainee reached the Admin screen or the 📄 Case Output Summary tab: ${JSON.stringify(tr)}`);
    if (tr.page) fail('cmCaseOutput.pageHtml() drew the summary for a trainee');
    await page.evaluate(() => { state.adminPreview = true; goto('admin'); render(); }); await page.waitForTimeout(200);
    if (await page.evaluate(() => !!document.querySelector('[onclick*="caseoutput"]') || !!document.querySelector('.cos-card'))) fail('👁 Trainee view shows the 📄 Case Output Summary');
    await page.evaluate(() => { state.adminPreview = false; });
    // (🏅 My Performance: the trainee's own card has the 📐 Feedback Rubric link, never the 📄 Case Output Summary button)
    await page.evaluate(() => goto('scorecard'));
    await page.waitForSelector('.bs-pt .bs-pt-rlink', { timeout: 30000 }).catch(() => fail('🏅 My Performance has no 📐 Open the Feedback Rubric link'));
    await page.waitForTimeout(400);
    if (await page.evaluate(() => !!document.querySelector('.cos-card-btn, [data-cos-for]'))) fail('a trainee\'s own card shows the 📄 Case Output Summary button');

    // the records
    await page.evaluate(async ([ANN, BEN, CY, BATCH, BEN_NAME]) => {
        const [d1, d2] = DAYS.filter(d => d.cf), t = (m) => new Date(Date.now() - m * 60000).toISOString();
        // (two activities taught on Day 1: one graded, its best grade 82 over a later 60; one handed in, its grade not back yet)
        const kinds = {}; (window.CM_CASE_FLOW.days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { kinds[b.id] = b.kind; })));
        const d1acts = []; ((window.CM_CASE_FLOW.sequence || []).find(sd => sd.n === 1) || { phases: [] }).phases.forEach(ph => (ph.blocks || []).forEach(id => { if (kinds[id] === 'activity' && !/-drive$/.test(id) && !d1acts.includes(id)) d1acts.push(id); }));
        const act = { id: d1acts[0] }, other = d1acts[1];
        const docs = (cmCmsFile.plan().days[1] || {}).docs || [];
        const N = CM_CF_EXHIBITS.notes['d1m3-a1'];
        const ann = { id: ANN, name: 'Ann Output', batch: BATCH, approved: true, registeredAt: t(5000),
            dayProgress: { [d1.id]: { score: 90, passed: true, done: true, date: t(300), history: [{ score: 90, passed: true, date: t(300) }] }, [d2.id]: { score: 60, passed: false, date: t(200), history: [{ score: 60, passed: false, date: t(200) }] } } };
        const annData = { 'day-progress': ann.dayProgress, 'drive-setup': { score: 100, ok: true, attempts: 1, at: t(350) }, 'drive-grades': { 2: { score: 74, passed: true, at: t(150) } },
            'cf-ai-grades': { v: 1, calls: {}, blocks: { [act.id]: { score: 82, tier: 'Proficient', at: t(320), tries: 2, last: { score: 60 } }, [other]: { draft: 'x', handIn: { at: t(10) }, tries: 0 } } },
            'doc-filing': docs[0] ? { [docs[0].id]: { name: 'Doe - Intake.pdf', category: docs[0].cms, attempts: 1, filed: true, at: t(310) } } : {},
            'case-flow': { notes: { 'd1m3-a1': { planAt: t(305), planGot: N.plan.required.map((q, i) => i % 2 === 0) } } } };
        const ben = { id: BEN, name: BEN_NAME, batch: BATCH, approved: true, registeredAt: t(4000), dayProgress: { [d1.id]: { score: 75, passed: true, done: true, date: t(100), history: [{ score: 75, passed: true, date: t(100) }] } } };
        const cy = { id: CY, name: 'Cy Output', batch: BATCH, approved: true, registeredAt: t(3000) };
        for (const [r, data] of [[ann, annData], [ben, { 'day-progress': ben.dayProgress }], [cy, {}]]) { await sharedSet('trainee:' + r.id, r); await sharedSet('progress:' + r.id, { data }); }
    }, [ANN, BEN, CY, BATCH, BEN_NAME]);

    // 1. the tab, after 📐 Feedback Rubric, opens the page
    await page.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove(); state.isAdmin = true; state.adminData = null; state.adminTab = 'rubric'; if (window.cmCmsRead) cmCmsRead.state.at = 0; cmScorecard.refresh(); goto('admin'); render(); });
    await page.waitForTimeout(500);
    const row = await page.evaluate(() => [...document.querySelectorAll('.cmsh-row .admin-tab-btn')].map(b => [((b.getAttribute('onclick') || '').match(/setAdminTab\('([^']+)'\)/) || [])[1], b.textContent.trim()]));
    const ids = row.map(r => r[0]), at = ids.indexOf('caseoutput');
    if (JSON.stringify(ids) !== JSON.stringify(['scorecards', 'rankreport', 'rubric', 'caseoutput'])) fail(`🏅 Scorecard's tabs should end 📐 Feedback Rubric, 📄 Case Output Summary: ${JSON.stringify(row)}`);
    if (at < 0 || row[at][1] !== '📄 Case Output Summary' || row[at - 1][1] !== '📐 Feedback Rubric') fail(`📄 Case Output Summary isn't right after 📐 Feedback Rubric: ${JSON.stringify(row)}`);
    await page.click('.cmsh-row .admin-tab-btn[onclick*="caseoutput"]').catch(() => fail('no 📄 Case Output Summary button to press'));
    await page.waitForFunction(() => document.querySelectorAll('.cos-card').length >= 3 && /LSH-/.test((document.querySelector('.cos-list') || {}).textContent || ''), null, { timeout: 40000 }).catch(() => fail('the summary never listed the three trainees with the CMS read'));
    await page.evaluate((b) => cmCaseOutput.search(b.toLowerCase()), BATCH);   // (only this check's batch: the server may hold other checks' trainees)
    const P = await page.evaluate(([ANN, BEN, CY]) => {
        const banner = (document.querySelector('.cmsh-screen .ft-banner h2') || {}).textContent || '';
        const rows = cmCaseOutput.rows() || [], cards = {};
        for (const id of [ANN, BEN, CY]) {
            const r = rows.find(x => x.id === id), el = [...document.querySelectorAll('.cos-card')].find(x => x.getAttribute('data-id') === id);
            if (!r || !el) { cards[id] = null; continue; }
            const cms = cmCmsFile.compute(r.c), days = DAYS.filter(d => d.cf).map(d => {
                const tr = el.querySelector(`tr[data-day="${d.cf.n}"]`), x = cms.days.find(y => y.n === d.cf.n), I = cmScorecard.dayItems(r.c, d);
                const av = xs => { const v = xs.map(z => z.pct).filter(v => typeof v === 'number'); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
                const cell = k => tr ? (tr.querySelector('.cos-' + k) || {}).textContent || '' : '';
                const mrow = tr && tr.nextElementSibling && tr.nextElementSibling.classList.contains('cos-mrow') ? tr.nextElementSibling : null;
                return { n: d.cf.n, shown: !!tr, cms: cell('cms'), docs: cell('docs'), bk: cell('bk'), ac: cell('ac'), ap: cell('ap'), miss: mrow ? [...mrow.querySelectorAll('.cos-mi')].map(m => m.textContent) : [],
                    want: { cms: x ? x.pct : null, bk: av(I.bd), bdN: I.bd.length, ap: av(I.ap), apN: I.ap.length,
                        missN: x ? x.areas.reduce((s, a) => s + a.items.filter(i => !i.optional && (i.pending || i.pct === 0)).length, 0) : 0 } };
            });
            cards[id] = { name: el.querySelector('.cos-name').textContent, nameHtml: el.querySelector('.cos-name').innerHTML, head: el.querySelector('.cos-h').textContent, src: el.querySelector('.cos-src').textContent,
                link: (el.querySelector('[data-cos-case]') || {}).textContent || '', nr: el.querySelectorAll('.cos-nr').length, html: el.innerHTML, days };
        }
        return { banner, cards, xss: !!window.__cosXss, imgs: document.querySelectorAll('.cos-list img').length, bold: document.querySelectorAll('.cos-name b').length };
    }, [ANN, BEN, CY]);
    if (!/Case Output Summary/.test(P.banner)) fail(`the page has no 📄 Case Output Summary banner: "${P.banner}"`);

    // 2. the numbers are the Scorecard's
    for (const [id, who] of [[ANN, 'Ann'], [BEN, 'Ben'], [CY, 'Cy']]) {
        const c = P.cards[id]; if (!c) { fail(`${who} has no card`); continue; }
        c.days.forEach(x => {
            if (!x.shown) return;
            const num = (t) => { const m = /(\d+)%/.exec(t); return m ? +m[1] : null; };
            if (num(x.cms) !== x.want.cms) fail(`${who} Day ${x.n}: 🗂 CMS file shows "${x.cms}", cmCmsFile.compute has ${x.want.cms}`);
            if (x.want.bdN && num(x.bk) !== x.want.bk) fail(`${who} Day ${x.n}: 📂 Backup shows "${x.bk}", cmScorecard.dayItems has ${x.want.bk}`);
            if (x.want.apN && num(x.ap) !== x.want.ap) fail(`${who} Day ${x.n}: 📝 Action Plan shows "${x.ap}", cmScorecard.dayItems has ${x.want.ap}`);
            if (x.want.missN && !new RegExp(`${x.want.missN} core items? missing`).test(x.cms)) fail(`${who} Day ${x.n}: "${x.cms}" doesn't say ${x.want.missN} core items missing`);
            if (Math.min(x.want.missN, 8) !== x.miss.length && x.want.missN <= 8) fail(`${who} Day ${x.n}: ${x.miss.length} core items listed, ${x.want.missN} missing`);
        });
    }
    const A = P.cards[ANN];
    if (A) {
        const d1 = A.days[0], d2 = A.days[1];
        if (!/33%/.test(d1.cms)) fail(`Ann's Day 1 CMS file should be 33% (core items only, 10 of 30 points): "${d1.cms}"`);
        if (!d1.miss.some(m => /Date of Loss entered/.test(m)) || !d1.miss.some(m => /Robert Smith listed as the adverse party/.test(m))) fail(`Ann's Day 1 missing core items aren't listed by name: ${JSON.stringify(d1.miss)}`);
        if (d1.miss.some(m => /phone number/.test(m))) fail('an optional (5-point) item is listed as missing');
        if (!/1 \/ \d+ filed/.test(d1.docs)) fail(`Ann's Day 1 documents should read 1 / due filed: "${d1.docs}"`);
        if (!/100%/.test(d1.bk)) fail(`Ann's Day 1 Backup Drive should be 100%: "${d1.bk}"`);
        if (!/2 handed in · 1 graded · best 82%/.test(d1.ac)) fail(`Ann's Day 1 activities should read 2 handed in · 1 graded · best 82% (the best grade, not the last): "${d1.ac}"`);
        if (!/1 handed in/.test(d1.ap)) fail(`Ann's Day 1 action plan isn't shown: "${d1.ap}"`);
        if (!/74%/.test(d2.bk)) fail(`Ann's Day 2 Backup Drive should be 74%: "${d2.bk}"`);
        if (!new RegExp(CASE).test(A.src) || !/John Doe/.test(A.src) || !/saved/.test(A.src)) fail(`Ann's CMS line lacks the Case ID, client or saved date: "${A.src}"`);
        if (!/Current day Day 2/.test(A.head) || !/Days passed 1\/5/.test(A.head)) fail(`Ann's header: "${A.head}"`);
        if (A.nr < 3) fail(`Ann's days not reached don't say "Not reached yet": ${A.nr}`);
        if (A.link !== `🗂 View ${CASE} in CaseWorX`) fail(`Ann has no "🗂 View ${CASE} in CaseWorX" link: "${A.link}"`);
    }
    const B = P.cards[BEN], C = P.cards[CY];
    if (B && !/No John Doe case in the CMS yet/.test(B.src)) fail(`Ben's CMS line should say there's no John Doe case: "${B.src}"`);
    if (C && !/Not read from LSH CaseWorX yet|not read from the CMS yet/i.test(C.src)) fail(`Cy's CMS line should say the file isn't read yet: "${C.src}"`);
    for (const [x, who] of [[B, 'Ben'], [C, 'Cy']]) if (x && (x.link || !/No case in CaseWorX yet/.test(x.src))) fail(`${who} has no CaseWorX case, yet: link "${x.link}", "${x.src}"`);
    if (C && C.nr !== 5) fail(`Cy (nothing done) should have five days "Not reached yet": ${C.nr}`);

    // 4. escaped
    if (B && B.name !== BEN_NAME) fail(`Ben's name isn't shown as text: "${B.name}"`);
    if (P.xss || P.imgs || P.bold) fail(`markup in a name or a CMS item ran on the page: ${JSON.stringify({ xss: P.xss, imgs: P.imgs, bold: P.bold })}`);
    if (A && !A.days[0].miss.some(m => m.includes('<img src=x'))) fail('the CMS item with markup isn\'t shown as text');

    // 3. 🗂 View <Case ID> in CaseWorX, through openTool
    const calls = await page.evaluate(() => { window.__cosCalls = []; const was = window.openTool; window.__cosWas = was; window.openTool = function(){ window.__cosCalls.push([...arguments]); };
        const b = document.querySelector('.cos-card [data-cos-case]'); if (b) b.click(); window.openTool = was; return window.__cosCalls; });
    if (JSON.stringify(calls) !== JSON.stringify([['cms', 'tab', 'traineeCase=' + encodeURIComponent(CASE)]])) fail(`🗂 View in CaseWorX should call openTool('cms', 'tab', 'traineeCase=${CASE}'): ${JSON.stringify(calls)}`);
    if (!(await page.evaluate(() => !!document.querySelector('.cos-help .cos-cw') && /Trainer tools.*Trainee Cases.*View/.test(document.querySelector('.cos-help').textContent)))) fail('the back-check line (Trainer tools → 👥 Trainee Cases → 👁 View) or 🗂 Open LSH CaseWorX is missing');

    // 5b. fits 1366×768, bold 16px+
    const fit = await page.evaluate(() => {
        const tiny = [...document.querySelectorAll('.cos-list *, .cos-help *, .cos-count, .cos-bar *')].filter(e => e.offsetParent && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
            .filter(e => { const s = getComputedStyle(e); return parseFloat(s.fontSize) < 16 || Number(s.fontWeight) < 700; }).map(e => `${e.tagName}.${e.className}:${e.textContent.trim().slice(0, 30)} ${getComputedStyle(e).fontSize}/${getComputedStyle(e).fontWeight}`).slice(0, 6);
        const wide = [...document.querySelectorAll('.cos-tw')].filter(w => w.scrollWidth > w.clientWidth + 2).length;
        return { tiny, wide, sideways: document.documentElement.scrollWidth - innerWidth };
    });
    if (fit.tiny.length) fail(`text under 16px or not bold: ${JSON.stringify(fit.tiny)}`);
    if (fit.wide) fail(`${fit.wide} day table(s) scroll sideways at 1366×768`);
    if (fit.sideways > 2) fail(`the page scrolls sideways by ${fit.sideways}px`);
    if (SHOT) { await page.evaluate(() => { const s = document.querySelector('.cos-count'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await page.waitForTimeout(300); await page.screenshot({ path: SHOT }); }

    // 4b. ⬇ Download CSV: a row per trainee per day
    const text = await CSV.grab(page, () => cmCaseOutput.csv());
    const T = text ? CSV.parse(text)[0] : null;
    if (!T) fail('⬇ Download CSV gave no file');
    else {
        if (T.head[0] !== 'Trainee' || !T.head.includes('CMS file %') || !T.head.includes('Core items missing (names)')) fail(`the CSV's header: ${JSON.stringify(T.head)}`);
        if (T.rows.length !== 15) fail(`the CSV should have 3 trainees × 5 days = 15 rows: ${T.rows.length}`);
        const a1 = T.rows.find(r => r[0] === 'Ann Output' && r[8] === 'Day 1'), i = T.head.indexOf('CMS file %'), j = T.head.indexOf('Core items missing (names)');
        if (!a1 || a1[i] !== '33' || !/Date of Loss entered/.test(a1[j])) fail(`the CSV's Ann Day 1 row: ${JSON.stringify(a1)}`);
    }

    // 4c. 🔍 search
    await page.fill('.cos-search input', `ANN-OUT-${tag}`);   // (by id, case aside: the server may hold another run's Ann)
    const vis = await page.evaluate(() => [...document.querySelectorAll('.cos-card')].filter(c => !c.hidden).map(c => c.getAttribute('data-id')));
    if (JSON.stringify(vis) !== JSON.stringify([ANN])) fail(`searching Ann's id should leave Ann alone: ${JSON.stringify(vis)}`);
    await page.fill('.cos-search input', 'ann output');
    const vis2 = await page.evaluate(() => [...document.querySelectorAll('.cos-card')].filter(c => !c.hidden).map(c => c.querySelector('.cos-name').textContent));
    if (!vis2.length || vis2.some(n => n !== 'Ann Output')) fail(`searching "ann output" should leave only Ann: ${JSON.stringify(vis2)}`);
    await page.fill('.cos-search input', 'zzzz-nobody');
    if (!(await page.evaluate(() => !document.querySelector('.cos-nomatch').hidden && ![...document.querySelectorAll('.cos-card')].some(c => !c.hidden)))) fail('a search that matches nobody should say so and show no card');
    await page.fill('.cos-search input', '');

    // 3b. 🏅 Open scorecard card
    await page.evaluate((id) => { const b = [...document.querySelectorAll('[data-cos-open]')].find(x => x.getAttribute('data-cos-open') === id); if (b) b.click(); }, ANN);
    await page.waitForFunction((id) => state.adminTab === 'scorecards' && [...document.querySelectorAll('.bs-pt')].some(x => x.getAttribute('data-id') === id), ANN, { timeout: 20000 }).catch(() => fail('🏅 Open scorecard card did not open Ann\'s Scorecard card'));

    // 6. on the trainer's card: 📄 Case Output Summary on 📐 Open the Feedback Rubric's line, after its sentence, opening that trainee's summary alone
    await page.waitForFunction((id) => !!document.querySelector(`.bs-pt[data-id="${id}"] .bs-pt-rlink`), ANN, { timeout: 20000 }).catch(() => {});
    const cb = await page.evaluate((id) => { const card = document.querySelector(`.bs-pt[data-id="${id}"]`), a = card && card.querySelector('.bs-pt-rlink'), b = a && a.nextElementSibling;
        const s = b ? getComputedStyle(b) : null;
        const after = b ? String((b.nextSibling && b.nextSibling.textContent) || '').trim() : 'no button';
        return { rubric: !!a, beside: !!(b && b.matches('.cos-card-btn')), last: !after, after, text: b ? b.textContent.trim() : '', for: b ? b.getAttribute('data-cos-for') : '', px: s ? parseFloat(s.fontSize) : 0, w: s ? Number(s.fontWeight) : 0 }; }, ANN);
    if (!cb.rubric) fail('Ann\'s Scorecard card has no 📐 Open the Feedback Rubric link');
    else if (!cb.beside || cb.text !== '📄 Case Output Summary' || cb.for !== ANN) fail(`the 📄 Case Output Summary button isn't right beside 📐 Open the Feedback Rubric on Ann's card: ${JSON.stringify(cb)}`);
    else if (cb.px < 16 || cb.w < 700) fail(`the card's 📄 Case Output Summary button is ${cb.px}px weight ${cb.w}`);
    if (cb.beside && !cb.last) fail(`the card's 📄 Case Output Summary button splits the rubric link's sentence (text after it: "${cb.after}")`);
    if (SHOT) { await page.evaluate((id) => { const b = document.querySelector(`.bs-pt[data-id="${id}"] .cos-card-btn`); if (b) window.scrollTo(0, b.getBoundingClientRect().top + scrollY - 300); }, ANN); await page.waitForTimeout(300); await page.screenshot({ path: SHOT.replace(/\.png$/, '-card.png') }); }
    await page.evaluate((id) => { const b = document.querySelector(`.bs-pt[data-id="${id}"] .cos-card-btn`); if (b) b.click(); }, ANN);
    await page.waitForFunction(() => state.adminTab === 'caseoutput' && document.querySelectorAll('.cos-card').length > 0, null, { timeout: 20000 }).catch(() => fail('the card\'s 📄 Case Output Summary button didn\'t open the summary'));
    const one = await page.evaluate(() => ({ shown: [...document.querySelectorAll('.cos-card')].filter(c => !c.hidden).map(c => c.getAttribute('data-id')), only: (document.querySelector('.cos-only') || {}).textContent || '', q: (document.querySelector('.cos-search input') || {}).value }));
    if (JSON.stringify(one.shown) !== JSON.stringify([ANN]) || !/Ann Output/.test(one.only) || one.q !== 'ann output') fail(`the summary should open on Ann alone: ${JSON.stringify(one)}`);
    await page.click('.cos-all').catch(() => fail('no Show every trainee button'));
    await page.waitForTimeout(400);
    if (await page.evaluate(() => [...document.querySelectorAll('.cos-card')].filter(c => !c.hidden).length) < 3) fail('Show every trainee didn\'t bring the other trainees back');

    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('📄 Case Output Summary: right after 📐 Feedback Rubric; each trainee\'s CMS file % and core items missing, documents, Backup Drive, activities and action plans match the Scorecard; 🗂 View <Case ID> in CaseWorX opens it through openTool; escaped; search; CSV; trainers only; fits 1366×768; 📄 beside 📐 Open the Feedback Rubric on a trainer\'s card opens that trainee alone, never on a trainee\'s own card.');
})().catch(e => { console.error(e); process.exit(1); });
