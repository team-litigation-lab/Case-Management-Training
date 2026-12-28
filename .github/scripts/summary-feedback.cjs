// @check browser — 💬 Summary feedback: a trainer writes and saves a trainee's summary on their 🏅 Scorecard card (✨ drafted from the scorecard, quick picks), kept trainer-owned on the Worker (a trainee can't write, forge or drop it); the card lists every manual feedback with who and when; 📤 Send progress opens with it; the trainee's 🏅 My Performance and 📒 Progress Log show it and the notes (no private note); all escaped; fits 1366×768
// js/cm-summary-feedback.js, with the trainee's graded work saved the way the page
// saves it and manual feedback of every kind in their feedback:<id> (a 🧑‍🏫 note on a graded activity and on a Skill Builder,
// a 📤 Send progress note, a sent day review with a private trainer note, a 💬 note on a day's graded piece):
//   0. the Worker (worker-harness): a trainer's summary is stored and the trainee reads it; the trainee's saves (a stale copy
//      without it, one that rewrites it, one on a record with none) never write, change or drop it; a base record that lost
//      it gets it laid back from the trainer's part; a trainer's removal stays removed;
//   1. the trainer, on the trainee's card: 💬 Trainer feedback sits above 📤 Send progress and lists every manual feedback
//      with who wrote it and when (the private note too, marked); ✨ Draft from the scorecard fills the boxes from the card's
//      numbers; a quick pick adds its line; 💾 Save summary writes feedback:<id>.summary {text, strengths, work, next, by, at};
//      what was typed is shown escaped; 📤 Send progress opens with the summary in its 💬 Trainer's feedback; ⬇ Download has a
//      "💬 Trainer feedback" table; the section fits 1366 wide in type of 16px or more;
//   2. the trainee: 🏅 My Performance opens with 💬 Summary from your trainer (above ✅ the passing score) and the notes under
//      it, escaped, with no private trainer note; 📒 My Progress Log opens with the summary (then 📬 Progress from your trainer);
// SFB_SHOT_DIR=<dir> saves sfb-trainer.png (the trainer's card) and sfb-trainee.png (My Performance) at 1366×768.
// Usage: node .github/scripts/summary-feedback.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const path = require('path');
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const { harness } = require('./worker-harness.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const SHOTS = process.env.SFB_SHOT_DIR || '';
const failures = []; const fail = (m) => failures.push(m);
const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
const BATCH = 'B122826';

async function workerPart() {
    const h = await harness();
    const t = (await h.api('/api/auth/trainee', { name: 'Sue Summary', batch: BATCH })).body;
    const key = 'feedback:' + t.id;
    const S1 = { text: 'Steady first week.', strengths: 'Clear notes.', work: 'Set the callback.', next: 'Finish Day 2.', by: 'Coach Kim', at: '2026-12-20T10:00:00.000Z' };
    await h.set(key, { days: { 11: { status: 'draft', summary: 'my auto-review' } } }, t.token);
    await h.set(key, Object.assign({}, await h.get(key), { summary: S1 }));
    let fb = await h.get(key);
    if (!fb || !fb.summary || fb.summary.text !== S1.text) fail(`[Worker] the trainer's summary should be stored: ${JSON.stringify(fb && fb.summary)}`);
    if (!fb || !fb.days[11] || fb.days[11].summary !== 'my auto-review') fail('[Worker] the trainee\'s own review should stay beside the summary');
    const mine = JSON.parse(((await h.api('/api/storage/get', { key }, t.token)).body || {}).value || 'null');
    if (!mine || !mine.summary || mine.summary.text !== S1.text) fail(`[Worker] the trainee should read their summary: ${JSON.stringify(mine && mine.summary)}`);
    await h.set(key, { days: { 12: { status: 'draft', summary: 'day 2 auto-review' } } }, t.token);   // a stale copy, no summary
    await h.set(key, { days: {}, summary: { text: 'forged by the trainee', by: 'Coach Kim', at: '2027-01-01T00:00:00.000Z' } }, t.token);
    fb = await h.get(key);
    if (!fb.summary || JSON.stringify(fb.summary) !== JSON.stringify(S1)) fail(`[Worker] a trainee's save should never change or drop the summary: ${JSON.stringify(fb.summary)}`);
    if (!fb.days[12] || fb.days[12].summary !== 'day 2 auto-review') fail('[Worker] the trainee\'s later review should land');
    const base = h.raw(key); delete base.summary; h.rawPut(key, base);   // a stale KV read of the base record
    fb = await h.get(key);
    if (!fb.summary || fb.summary.text !== S1.text) fail(`[Worker] the trainer's part should lay the summary back over the record: ${JSON.stringify(fb.summary)}`);
    const t2 = (await h.api('/api/auth/trainee', { name: 'Tom Forge', batch: BATCH })).body;
    await h.set('feedback:' + t2.id, { days: {}, summary: { text: 'I am great', by: 'Coach Kim', at: '2026-12-21T00:00:00.000Z' } }, t2.token);
    const f2 = await h.get('feedback:' + t2.id);
    if (f2 && f2.summary) fail(`[Worker] a trainee should never write a summary onto their own record: ${JSON.stringify(f2.summary)}`);
    const cleared = Object.assign({}, await h.get(key)); delete cleared.summary; await h.set(key, cleared);
    await h.set(key, { days: {} }, t.token);
    fb = await h.get(key);
    if (fb.summary) fail(`[Worker] a summary a trainer removed should stay removed: ${JSON.stringify(fb.summary)}`);
}

(async () => {
    await workerPart();
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    const page = await ctx.newPage();
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    page.on('dialog', d => d.accept());
    const get = (key) => page.evaluate(async (key) => JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json())).value || 'null'), key);
    const put = (key, value) => page.evaluate(([key, value]) => fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(value) }) }), [key, value]);
    const clear = () => page.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove(); });
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    await signIn(page, 'Sam', 'Summary' + tag, BATCH);
    const id = await page.evaluate(() => state.traineeId), dom = id.replace(/[^A-Za-z0-9_-]/g, '_');
    // (the 🧰 Open your tools pop-up a new trainee gets is not what is checked here: kept out of the way of the clicks)
    await page.addStyleTag({ content: '#ktLogin{display:none !important;}' });
    if (!await page.evaluate(() => !!window.cmSummaryFeedback)) fail('index.html should load js/cm-summary-feedback.js');
    // graded work, as the page saves it: Day 1's Knowledge Check and one graded activity under the pass mark
    const seed = await page.evaluate(async () => { const o = document.getElementById('ktLogin'); if (o) o.remove();
        let a = null; (window.CM_CASE_FLOW.days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { if (!a && d.n === 1 && b.kind === 'activity' && b.act && !/-drive$/.test(b.id)) a = b; })));
        const d1 = DAYS.find(x => x.cf && x.cf.n === 1);
        state.progress = { [d1.id]: { score: 90, done: true, history: [{ score: 90, passed: true }] } }; await storeSet('day-progress', state.progress);
        await storeSet('cf-ai-grades', { v: 1, calls: {}, blocks: { [a.id]: { score: 62, tier: 'Developing', subs: { accuracy: 66, presence: 60, risk: 58, efficiency: 64 }, strengths: ['Every channel logged with its time'], gaps: ['No callback set'], growth: [], at: new Date().toISOString(), tries: 1 } } });
        await cloudSaveNow(); return { act: a.id, title: a.title, d1: d1.id }; });
    const rec = await get('trainee:' + id) || {}; rec.approved = true; rec.dayProgress = Object.assign({}, rec.dayProgress, await page.evaluate(() => state.progress)); await put('trainee:' + id, rec);
    // manual feedback of every kind, as each feature saves it
    const at = (d) => new Date(Date.now() - d * 3600e3).toISOString();
    await put('feedback:' + id, {
        days: { [seed.d1]: { status: 'sent', rating: 'On Track', summary: 'Day review: a solid Day 1.', strengths: ['Clear intake notes'], areasToBuild: ['Dates'], nextDayFocus: [], sentBy: 'Coach Kim', sentAt: at(5), trainerNote: 'Private: watch the dates.' } },
        activities: { [seed.act]: { comment: 'Activity note: log every channel with its time.', by: 'Coach Kim', at: at(4) }, 'sb:calendar': { comment: 'Skill Builder note: check each conflict twice.', by: 'Coach Lee', at: at(3) } },
        reports: [{ id: 'rp1', at: at(2), by: 'Coach Kim', snapshot: { overall: 70, result: 'Not yet', days: [], missing: [] }, note: 'Send progress note: keep going, Sam.', dayNotes: { 1: 'Send progress day note: Day 1 intake was clear.' } }],
        pieces: { '1|Opening the file': { text: 'Piece note: the file was opened right.', at: at(1) } }
    });
    const toTrainer = async () => { await page.evaluate(() => { state.isAdmin = true; state.adminData = null; delete state.adminTab; cmScorecard.refresh(); goto('admin'); });
        await page.waitForSelector('.cmsh-screen #scx-scores', { timeout: 30000 }); await page.evaluate((b) => cmScorecard.batch(typeof batchShow === 'function' ? (batchShow(b) || b) : b), BATCH);
        await page.evaluate((id) => cmScorecard.only(id), id);
        await page.waitForSelector(`#bs-pt-${dom} .sfb-trainer`, { timeout: 20000 }).catch(() => fail('the trainee\'s card has no 💬 Trainer feedback')); };

    // 1. the trainer
    await toTrainer();
    const card = await page.evaluate((d) => { const s = document.querySelector(`#bs-pt-${d} .sfb-trainer`), sp = document.querySelector(`#bs-pt-${d} .sp-card`);
        return s ? { text: s.innerText, beforeSend: !!(sp && (s.compareDocumentPosition(sp) & Node.DOCUMENT_POSITION_FOLLOWING)), chips: [...s.querySelectorAll('.sfb-chip')].map(c => ({ cls: c.className, line: c.title })) } : null; }, dom);
    if (card) {
        if (!card.beforeSend) fail('💬 Trainer feedback should sit above 📤 Send progress on the card');
        ['Activity note: log every channel', 'Skill Builder note: check each conflict twice', 'Send progress note: keep going', 'Send progress day note: Day 1 intake was clear', 'Day review: a solid Day 1', 'Private: watch the dates', 'Piece note: the file was opened right'].forEach(t => {
            if (!card.text.includes(t)) fail(`the card should list "${t}" with the other manual feedback: ${card.text.slice(0, 900)}`); });
        if (!/Coach Kim · \w{3} \d{1,2}, \d{4}/.test(card.text) || !/Coach Lee/.test(card.text)) fail(`each feedback should say who wrote it and when: ${card.text.slice(0, 600)}`);
        if (!/Day 1[\s\S]*Activity note[\s\S]*Across the course[\s\S]*Skill Builder note/.test(card.text)) fail(`the feedback should be grouped by day, then across the course: ${card.text.slice(0, 900)}`);
        if (!/not shown to the trainee/.test(card.text)) fail('the private trainer note should be marked as not shown to the trainee');
    }
    await clear(); await page.click(`#bs-pt-${dom} .sfb-draft`);
    const draft = await page.evaluate((d) => Object.fromEntries([...document.querySelectorAll(`#bs-pt-${d} .sfb-trainer textarea[data-f]`)].map(t => [t.dataset.f, t.value])), dom);
    if (!/\d+% overall/.test(draft.text || '')) fail(`✨ Draft from the scorecard should start from the Overall: ${JSON.stringify(draft)}`);
    if (!(draft.work || '').trim() || !(draft.next || '').trim()) fail(`the draft should say what to work on and what next: ${JSON.stringify(draft)}`);
    if (!card || !card.chips.length) fail('the card should offer quick picks from the scorecard');
    const OVERALL = 'Sam is on track overall: steady work on the file.', XSS = '<img src=x onerror="window.__sfbXss=1"> Clear notes & good <b>tone</b>';
    await page.fill(`#bs-pt-${dom} textarea[data-f="text"]`, OVERALL);
    await page.fill(`#bs-pt-${dom} textarea[data-f="strengths"]`, XSS);
    await page.fill(`#bs-pt-${dom} textarea[data-f="work"]`, 'Set the callback every time.');
    await page.fill(`#bs-pt-${dom} textarea[data-f="next"]`, 'Finish Day 2.');
    const pick = card && card.chips.findIndex(c => /sfb-c-work/.test(c.cls));
    if (pick >= 0) { await clear(); await page.locator(`#bs-pt-${dom} .sfb-chip`).nth(pick).click();
        const w = await page.inputValue(`#bs-pt-${dom} textarea[data-f="work"]`);
        if (!w.includes(card.chips[pick].line) || !w.startsWith('Set the callback every time.')) fail(`a quick pick should add its line to its box: ${w}`); }
    const work = await page.inputValue(`#bs-pt-${dom} textarea[data-f="work"]`);
    await clear(); await page.click(`#bs-pt-${dom} .sfb-save`); await page.waitForTimeout(1200);
    const fb = await get('feedback:' + id) || {}, sm = fb.summary || {};
    if (sm.text !== OVERALL || sm.strengths !== XSS || sm.work !== work.trim() || sm.next !== 'Finish Day 2.' || !sm.by || !/^\d{4}-\d\d-\d\dT/.test(sm.at || '')) fail(`💾 Save summary should write feedback:<id>.summary {text, strengths, work, next, by, at}: ${JSON.stringify(sm)}`);
    if (!fb.activities || !fb.activities[seed.act] || !(fb.reports || []).length || !fb.days[seed.d1]) fail('saving the summary should keep the record\'s other feedback');
    await page.waitForSelector(`#bs-pt-${dom} .sfb-trainer`, { timeout: 8000 }).catch(() => {});
    const after = await page.evaluate((d) => { const s = document.querySelector(`#bs-pt-${d} .sfb-trainer`);
        return s ? { st: (s.querySelector('.sfb-st') || {}).textContent || '', list: (s.querySelector('.sfb-all') || {}).innerText || '', img: !!s.querySelector('.sfb-all img, .sfb-all b b'), box: (s.querySelector('textarea[data-f="strengths"]') || {}).value, xss: window.__sfbXss } : null; }, dom);
    if (!after || !/Saved/.test(after.st)) fail(`the card should say the summary is saved: ${after && after.st}`);
    if (!after || !after.list.includes('Summary feedback') || !after.list.includes(OVERALL) || !after.list.includes('<img src=x')) fail(`the saved summary should join the card's list, shown as text: ${after && after.list.slice(0, 500)}`);
    if (!after || after.img || after.xss) fail('what the trainer typed should be escaped on the card (no element made from it, no script run)');
    if (!after || after.box !== XSS) fail(`the summary box should hold what was saved: ${after && after.box}`);
    // 📤 Send progress opens with the summary
    await clear(); await page.click(`#bs-pt-${dom} .sp-go`);
    await page.waitForSelector('#spRoot #spNote', { timeout: 5000 }).catch(() => fail('📤 Send progress opened no panel'));
    await page.waitForTimeout(200);
    const note = await page.evaluate(() => (document.getElementById('spNote') || {}).value || '');
    if (!note.startsWith(OVERALL) || !note.includes('Strengths:') || !note.includes(XSS) || !note.includes('Finish Day 2.')) fail(`📤 Send progress's 💬 Trainer's feedback should open with the summary: ${note.slice(0, 400)}`);
    // (that note is Sam's alone: "Send to everyone shown" waits for the trainer to clear it or write one for everyone)
    const bulk = await page.evaluate(async () => { const n = await cmSendProgress.sendAll(); return { n, toast: (document.getElementById('toast') || {}).textContent || '' }; });
    if (bulk.n !== 0 || !/summary feedback, for them alone/.test(bulk.toast)) fail(`"Send to everyone shown" should not send one trainee's summary to everyone: ${JSON.stringify(bulk)}`);
    if (((await get('feedback:' + id)) || {}).reports.length !== 1) fail('no report should have been sent with the summary prefilled');
    await page.evaluate(() => cmSendProgress.close());
    // ⬇ Download's 💬 Trainer feedback table
    const tbl = await page.evaluate(() => { const T = cmBatchSheet.csvTables(cmScorecard.shown()), x = T.find(t => t.id === 'trainer-feedback'); return x ? { head: x.head, rows: x.rows.map(r => r.map(c => c.v)), first: T[0].title } : null; });
    if (!tbl || tbl.first !== '🏅 Scores') fail('⬇ Download should still start with 🏅 Scores');
    if (!tbl || tbl.head.join('|') !== 'Trainee|Day|Where|Feedback|By|When' || !tbl.rows.some(r => /Summary feedback/.test(r[2]) && r[3].startsWith(OVERALL)) || !tbl.rows.some(r => r[1] === 'Day 1' && /Activity note/.test(r[3]))) fail(`⬇ Download should carry a 💬 Trainer feedback table: ${JSON.stringify(tbl && [tbl.head, tbl.rows.slice(0, 3)])}`);
    // fits 1366×768, type 16px or more
    await page.evaluate((d) => document.querySelector(`#bs-pt-${d} .sfb-trainer`).scrollIntoView({ block: 'start' }), dom); await page.waitForTimeout(300);
    const fitT = await page.evaluate((d) => { const s = document.querySelector(`#bs-pt-${d} .sfb-trainer`), r = s.getBoundingClientRect();
        const small = [...s.querySelectorAll('b, p, small, span, textarea, button, summary, h4, h5')].filter(x => x.offsetParent && x.textContent.trim() || x.tagName === 'TEXTAREA').map(x => [x.tagName + '.' + x.className, parseFloat(getComputedStyle(x).fontSize)]).filter(([, f]) => f < 16);
        const over = [...s.querySelectorAll('*')].filter(x => x.getBoundingClientRect().right > r.right + 1).map(x => x.tagName + '.' + x.className).slice(0, 5);
        return { doc: document.documentElement.scrollWidth, win: innerWidth, right: r.right, small: small.slice(0, 5), over }; }, dom);
    if (fitT.doc > fitT.win || fitT.right > fitT.win) fail(`the trainer's card should fit 1366 wide: ${JSON.stringify(fitT)}`);
    if (fitT.over.length) fail(`nothing should spill out of 💬 Trainer feedback: ${JSON.stringify(fitT.over)}`);
    if (fitT.small.length) fail(`💬 Trainer feedback's type should be 16px or more: ${JSON.stringify(fitT.small)}`);
    const noToast = () => page.evaluate(() => { const t = document.getElementById('toast'); if (t) t.style.visibility = 'hidden'; });
    if (SHOTS) { await noToast(); await page.screenshot({ path: path.join(SHOTS, 'sfb-trainer.png') }); }

    // 2. the trainee: 🏅 My Performance and 📒 My Progress Log
    await page.evaluate(async () => { state.isAdmin = false; state.adminData = null; await loadMyFeedbackCore(); goto('scorecard'); render(); });
    await page.waitForSelector('.sfb-mine', { timeout: 20000 }).catch(() => fail('🏅 My Performance has no 💬 Summary from your trainer'));
    const me = await page.evaluate(() => { const s = document.querySelector('.sfb-mine'), pass = document.querySelector('.scx-pass');
        return s ? { text: s.innerText, first: !!(pass && (s.compareDocumentPosition(pass) & Node.DOCUMENT_POSITION_FOLLOWING)), inCard: !!s.closest('.scx-card'), top: s.getBoundingClientRect().top + scrollY,
            img: !!s.querySelector('img, b b'), xss: window.__sfbXss, doc: document.documentElement.scrollWidth, win: innerWidth, right: s.getBoundingClientRect().right } : null; });
    if (me) {
        if (!me.first || !me.inCard) fail('💬 Summary from your trainer should open My Performance, above ✅ the passing score');
        if (!/💬 Summary from your trainer/.test(me.text) || !me.text.includes(OVERALL) || !me.text.includes('<img src=x onerror') || !me.text.includes('Set the callback every time.') || !me.text.includes('Finish Day 2.')) fail(`My Performance should show the summary with its parts: ${me.text.slice(0, 600)}`);
        ['Activity note: log every channel', 'Skill Builder note', 'Send progress note: keep going', 'Day review: a solid Day 1', 'Piece note'].forEach(t => { if (!me.text.includes(t)) fail(`My Performance should show the trainer's "${t}": ${me.text.slice(0, 900)}`); });
        if (me.text.includes('Private: watch the dates')) fail('the private trainer note should never show to the trainee');
        if (me.img || me.xss) fail('the summary should be escaped on My Performance');
        if (me.doc > me.win || me.right > me.win) fail(`My Performance should fit 1366 wide: ${JSON.stringify(me)}`);
    }
    if (SHOTS) { await page.evaluate(() => { const s = document.querySelector('.sfb-mine'); if (s) window.scrollTo(0, Math.max(0, s.getBoundingClientRect().top + scrollY - 160)); }); await page.waitForTimeout(300); await noToast(); await page.screenshot({ path: path.join(SHOTS, 'sfb-trainee.png') }); }
    await page.evaluate(() => { goto('dashboard'); render(); }); await page.waitForTimeout(800);
    const log = await page.evaluate(() => { const s = document.querySelector('#myProgressLog .sfb-log');
        return s ? { text: s.innerText, notes: (s.querySelector('.sfb-all') || {}).textContent || '', first: !!document.querySelector('#myProgressLog .plog-h + .sfb-log'), inboxAfter: !!document.querySelector('#myProgressLog .sfb-log + #spInbox') } : null; });
    if (!log) fail('📒 My Progress Log should show 💬 Summary from your trainer');
    else { if (!log.first) fail('the summary should open 📒 My Progress Log');
        if (!log.text.includes(OVERALL) || !log.notes.includes('Activity note')) fail(`📒 My Progress Log should show the summary and the notes: ${log.text.slice(0, 400)}`);
        if (!log.inboxAfter) fail('📬 Progress from your trainer should follow the summary in 📒 My Progress Log');
        if (log.text.includes('Private: watch the dates')) fail('the private trainer note should never show in the Progress Log'); }

    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('💬 Summary feedback: saved on the card (drafted, quick picks) and kept trainer-owned on the Worker; every manual feedback on the card with who and when; Send progress opens with it; the trainee sees it on My Performance and in the Progress Log; escaped; fits 1366×768.');
    console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
