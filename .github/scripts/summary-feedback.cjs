// @check browser — 💬 Summary feedback: a trainer writes and saves a trainee's summary on their 🏅 Scorecard card (✨ drafted from the scorecard, quick picks), kept trainer-owned on the Worker (a trainee can't write, forge or drop it); the card lists every manual feedback with who and when; 📤 Send progress opens with it; the trainee's 🏅 My Performance and 📒 Progress Log show it and the notes (no private note); the 🏆 Rankings report's Trainer's Feedback column shows it (filled, empty, escaped) and an edit there saves the same summary; all escaped; fits 1366×768
// js/cm-summary-feedback.js (and its column in js/cm-rankings.js), with the trainee's graded work saved the way the page
// saves it and manual feedback of every kind in their feedback:<id> (a 🧑‍🏫 note on a graded activity and on a Skill Builder,
// a 📤 Send progress note, a sent day review with a private trainer note, a 💬 note on a day's graded piece):
//   0. the Worker (worker-harness): a trainer's summary is stored and the trainee reads it; the trainee's saves (a stale copy
//      without it, one that rewrites it, one on a record with none) never write, change or drop it; a base record that lost
//      it gets it laid back from the trainer's part; a trainer's removal stays removed;
//   1. the trainer, on the trainee's card: 💬 Trainer feedback sits above 📤 Send progress and lists every manual feedback
//      with who wrote it and when (the private note too, marked); ✨ Draft from the scorecard fills the boxes from the card's
//      numbers; what is typed and not saved stays through a redraw, the focus with it; a quick pick adds its line;
//      💾 Save summary writes feedback:<id>.summary {text, strengths, work, next, by, at};
//      what was typed is shown escaped; 📤 Send progress opens with the summary in its 💬 Trainer's feedback (and "Send to
//      everyone shown" won't send that one trainee's summary to everyone); ⬇ Download has a
//      "💬 Trainer feedback" table; the section fits 1366 wide in type of 16px or more;
//   2. the trainee: 🏅 My Performance opens with 💬 Summary from your trainer (above ✅ the passing score) and the notes under
//      it, escaped, with no private trainer note; 📒 My Progress Log opens with the summary (then 📬 Progress from your trainer);
//   3. 🏆 Rankings & Progress Report: a Trainer's Feedback column right after Challenges: the summary condensed with
//      "— <trainer>, <date>", the newest feedback from anywhere where there is no summary (never a private note), "No trainer feedback yet" in grey
//      italics where there is none, a long one clipped, HTML shown as text; clicking a cell edits all of it and saves the
//      trainee's summary in feedback:<id> (none in rankings:<batch>), which the 🏅 Scorecard card then shows; ⬇ CSV, the
//      snapshot, the PNG and a share link (report.html?s=, signed out) carry the column; the report still fits 1366 wide.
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
    // what is typed and not saved yet stays through a redraw (a background refresh, the admin shell's own while the grades
    // load), and the box that had the focus keeps it
    await page.focus(`#bs-pt-${dom} textarea[data-f="next"]`);
    const kept = await page.evaluate((d) => { render(); return new Promise(res => setTimeout(() => { const s = document.querySelector(`#bs-pt-${d} .sfb-trainer`), a = document.activeElement;
        res(s ? { vals: Object.fromEntries([...s.querySelectorAll('textarea[data-f]')].map(t => [t.dataset.f, t.value])), st: (s.querySelector('.sfb-st') || {}).textContent || '', focus: (a && a.dataset && a.dataset.f) || (a && a.tagName) || '' } : null); }, 60)); }, dom);
    if (!kept || kept.vals.text !== OVERALL || kept.vals.strengths !== XSS || kept.vals.work !== 'Set the callback every time.' || kept.vals.next !== 'Finish Day 2.' || !/Not saved yet/.test(kept.st) || kept.focus !== 'next')
        fail(`a redraw should keep what the trainer typed and hasn't saved, and the focus: ${JSON.stringify(kept)}`);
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

    // 3. 🏆 Rankings & Progress Report: the Trainer's Feedback column
    const RK = await page.evaluate(async ({ BATCH, tag, id, seed }) => {
        const now = new Date().toISOString(), older = new Date(Date.now() - 3 * 864e5).toISOString(), newer = new Date(Date.now() - 36e5).toISOString();
        const real = await sharedGet('trainee:' + id), rfb = await sharedGet('feedback:' + id);
        const mk = (key, name, fbRec) => ({ id: `${key}-${tag}--${BATCH.toLowerCase()}`, name: `${name} ${tag}`, batch: BATCH, approved: true, registeredAt: now, dayProgress: {}, __extra: { data: {}, fb: fbRec.days || {}, fbRec } });
        const long = 'Long summary ' + Array.from({ length: 80 }, (_, i) => 'word' + i).join(' ');
        state.isAdmin = true;
        state.adminData = [Object.assign({}, real, { __extra: { data: {}, fb: (rfb || {}).days || {}, fbRec: rfb || {} } }),
            mk('esc', 'Esc Ape', { summary: { text: '<script>window.__rkXss=1</script><img src=x onerror="window.__rkXss=1"> Great & "quoted"', by: 'Coach <i>Lee</i>', at: now } }),
            mk('rep', 'Rep Only', { reports: [{ id: 'r1', at: now, by: 'Coach Kim', note: 'Only a progress note here.', snapshot: {} }] }),
            mk('non', 'Non Feed', {}),
            mk('lon', 'Lon Text', { summary: { text: long, strengths: 'Fine.', by: 'Coach Kim', at: now } }),
            // (no summary: the newest feedback from anywhere, never a private note) a day review sent after a 📤 note, with a
            // private trainer note on it; a note on a graded activity alone; a private trainer note alone
            mk('rev', 'Rev Newest', { reports: [{ id: 'r0', at: older, by: 'Coach Kim', note: 'An older progress note.', snapshot: {} }],
                days: { [seed.d1]: { status: 'sent', rating: 'On Track', summary: 'This afternoon: careful intake, dates still to set.', strengths: ['Calm with the client'], areasToBuild: [], nextDayFocus: [], sentBy: 'Coach Kim', sentAt: newer, trainerNote: 'PRIVATE never in the report' } } }),
            mk('act', 'Act Only', { activities: { [seed.act]: { comment: 'Activity note only.', by: 'Coach Lee', at: newer } } }),
            mk('prv', 'Prv Only', { days: { [seed.d1]: { status: 'sent', auto: true, summary: 'The trainee\'s own auto-review.', trainerNote: 'PRIVATE only' } } })];
        state.adminBatchFilter = ''; cmRankings.reset(); state.adminTab = 'rankreport'; goto('admin'); render();
        for (let i = 0; i < 40 && !document.querySelector('#rkSheet .rk-row'); i++) await new Promise(r => setTimeout(r, 250));
        await new Promise(r => setTimeout(r, 1200)); render(); await new Promise(r => setTimeout(r, 300));
        const heads = [...document.querySelectorAll('#rkSheet thead th')].map(t => t.textContent.trim());
        const fi = heads.indexOf("TRAINER'S FEEDBACK");
        const rows = Object.fromEntries([...document.querySelectorAll('#rkSheet .rk-row')].map(tr => { const td = tr.children[fi] || document.createElement('td'), t = td.querySelector('.rk-t') || td;
            return [tr.children[1].innerText.split(' ')[0], { text: t.innerText.trim(), by: (td.querySelector('.rk-fb-by') || {}).textContent || '', italic: getComputedStyle(t).fontStyle, color: getComputedStyle(t).color, nofb: t.classList.contains('rk-nofb'), els: td.querySelectorAll('script, img, i').length, full: t.dataset.full || '' }]; }));
        const sheet = document.getElementById('rkSheet'), tb = document.querySelector('#rkSheet .rk-table');
        const thOver = [...document.querySelectorAll('#rkSheet thead th')].filter(t => t.scrollWidth > t.clientWidth + 1).map(t => t.textContent.trim());
        return { heads, fi, ci: heads.indexOf('CHALLENGES'), rows, xss: window.__rkXss, long: long.length,
            fit: { doc: document.documentElement.scrollWidth, win: innerWidth, sheet: sheet ? Math.ceil(sheet.getBoundingClientRect().right) : 0, tw: tb ? tb.scrollWidth : 0, tcw: tb ? tb.clientWidth : 0, thOver } };
    }, { BATCH, tag, id, seed });
    if (SHOTS) { await noToast(); await page.evaluate(() => { const s = document.getElementById('rkSheet'); if (s) window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); }); await page.screenshot({ path: path.join(SHOTS, 'sfb-rankings.png') }); }
    if (RK.fi < 0 || RK.fi !== RK.ci + 1) fail(`the report should have a TRAINER'S FEEDBACK column right after CHALLENGES: ${JSON.stringify(RK.heads)}`);
    const R = RK.rows;
    if (!R.Sam || !R.Sam.text.startsWith(OVERALL) || !/Strengths: /.test(R.Sam.text) || !/To work on: Set the callback every time\./.test(R.Sam.full) || !/Next steps: Finish Day 2\./.test(R.Sam.full)) fail(`Sam's cell should be the summary, condensed: ${JSON.stringify(R.Sam)}`);
    if (!R.Sam || !/^— .+, \w{3} \d{1,2}, \d{4}$/.test(R.Sam.by)) fail(`the cell should end with "— <trainer>, <date>" in small type: ${R.Sam && R.Sam.by}`);
    if (!R.Esc || !R.Esc.text.includes('<script>window.__rkXss=1</script>') || R.Esc.els || RK.xss || !R.Esc.by.includes('Coach <i>Lee</i>')) fail(`the cell should show HTML as text: ${JSON.stringify(R.Esc)} xss=${RK.xss}`);
    if (!R.Rep || R.Rep.text !== 'Only a progress note here.' || !/Coach Kim/.test(R.Rep.by) || !/Send progress/.test(R.Rep.by)) fail(`with no summary, the cell should show the latest 📤 Send progress note: ${JSON.stringify(R.Rep)}`);
    if (!R.Non || R.Non.text !== 'No trainer feedback yet' || R.Non.italic !== 'italic' || !R.Non.nofb || R.Non.by) fail(`with none, the cell should say "No trainer feedback yet" in grey italics: ${JSON.stringify(R.Non)}`);
    if (!R.Rev || !/^This afternoon: careful intake, dates still to set\. What you did well: Calm with the client\.$/.test(R.Rev.full || '') || /PRIVATE|older progress/.test(R.Rev.text + R.Rev.full + R.Rev.by) || !/Coach Kim/.test(R.Rev.by) || !/Day review/.test(R.Rev.by)) fail(`with no summary, the cell should show the newest feedback from anywhere (here a day review sent after a 📤 note), and never a private trainer note: ${JSON.stringify(R.Rev)}`);
    if (!R.Act || R.Act.text !== 'Activity note only.' || !/Coach Lee/.test(R.Act.by)) fail(`a note on a graded activity, the only feedback, should show in the cell: ${JSON.stringify(R.Act)}`);
    if (!R.Prv || R.Prv.text !== 'No trainer feedback yet' || /PRIVATE/.test(JSON.stringify(R.Prv))) fail(`a private trainer note should never show in the report: ${JSON.stringify(R.Prv)}`);
    if (!R.Lon || !R.Lon.text.endsWith('…') || R.Lon.text.length > 200 || !(R.Lon.full.length > RK.long)) fail(`a long feedback should be clipped in the cell (all of it kept for an edit): ${R.Lon && [R.Lon.text.length, R.Lon.text.slice(-20), R.Lon.full.length]}`);
    if (RK.fit.doc > RK.fit.win || RK.fit.sheet > RK.fit.win || RK.fit.tw > RK.fit.tcw + 1 || RK.fit.thOver.length) fail(`the report should still fit 1366 wide, every header in its column: ${JSON.stringify(RK.fit)}`);
    // ⬇ CSV, the snapshot (what a share link holds) and the PNG carry the column
    const carry = await page.evaluate(async () => {
        const csv = cmRankings.csvText(cmRankings.current().snap), snap = cmRankings.snapshot();
        const b = await cmRankings.pngBlob(), sig = [...new Uint8Array(await b.slice(0, 8).arrayBuffer())].join(',');
        return { head: (csv.split('\r\n')[2] || ''), rep: csv.split('\r\n').find(l => /Rep Only/.test(l)) || '', non: csv.split('\r\n').find(l => /Non Feed/.test(l)) || '', keys: [...new Set(snap.rows.flatMap(r => Object.keys(r)))], rep2: snap.rows.find(r => /Rep Only/.test(r.name)), sig };
    });
    if (!/"Challenges","Trainer's Feedback","General Attribute Rating"/.test(carry.head)) fail(`⬇ CSV should carry the Trainer's Feedback column after Challenges: ${carry.head}`);
    if (!/"Only a progress note here\. — Coach Kim, [^"]+"/.test(carry.rep) || !/"No trainer feedback yet"/.test(carry.non)) fail(`⬇ CSV's Trainer's Feedback cells: ${carry.rep} | ${carry.non}`);
    if (!carry.keys.includes('feedback') || !carry.keys.includes('feedbackBy') || carry.keys.includes('feedbackFull') || !carry.rep2 || carry.rep2.feedback !== 'Only a progress note here.') fail(`the snapshot should hold the cell (and nothing more): ${JSON.stringify(carry.keys)} ${JSON.stringify(carry.rep2)}`);
    if (carry.sig !== '137,80,78,71,13,10,26,10') fail(`📋 Copy as image should still make a PNG: ${carry.sig}`);
    // an edit from the report: the empty cell, then Sam's (which starts from all of the feedback, not the clipped cell)
    const nonId = `non-${tag}--${BATCH.toLowerCase()}`;
    await page.locator(`#rkSheet .rk-ed[data-f="feedback"][data-id="${nonId}"]`).click();
    const empty = await page.evaluate(() => { const a = document.activeElement; return a && a.isContentEditable ? a.textContent : null; });
    if (empty !== '') fail(`editing an empty Trainer's Feedback cell should start empty: ${JSON.stringify(empty)}`);
    await page.keyboard.type('Edited from the report. Strengths: Calm on calls. To work on: Dates. Next steps: Day 3.');
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const nfb = (await get('feedback:' + nonId)) || {}, ns = nfb.summary || {};
    if (ns.text !== 'Edited from the report.' || ns.strengths !== 'Calm on calls.' || ns.work !== 'Dates.' || ns.next !== 'Day 3.' || !ns.by || !ns.at) fail(`an edit of the cell should save the trainee's summary in feedback:<id>: ${JSON.stringify(ns)}`);
    const rk = await get('rankings:' + BATCH);
    if (rk && /feedback|Edited from the report/.test(JSON.stringify(rk.edits || {}))) fail(`the Trainer's Feedback should never be copied into rankings:<batch>: ${JSON.stringify(rk.edits)}`);
    const nonCell = await page.evaluate(() => { const tr = [...document.querySelectorAll('#rkSheet .rk-row')].find(x => /Non Feed/.test(x.children[1].textContent)); const t = tr && tr.querySelector('.rk-fb .rk-t'); return t ? { text: t.innerText.trim(), nofb: t.classList.contains('rk-nofb'), by: (tr.querySelector('.rk-fb-by') || {}).textContent || '' } : null; });
    if (!nonCell || !nonCell.text.startsWith('Edited from the report. Strengths: Calm on calls.') || nonCell.nofb || !nonCell.by) fail(`the cell should show the saved summary: ${JSON.stringify(nonCell)}`);
    const samCell = page.locator(`#rkSheet .rk-ed[data-f="feedback"][data-id="${id}"]`);
    await samCell.click();
    const startText = await page.evaluate(() => { const a = document.activeElement; return a && a.isContentEditable ? a.textContent : null; });
    if (!R.Sam || startText !== R.Sam.full) fail(`editing a cell should start from all of the feedback: ${JSON.stringify(startText && startText.slice(0, 120))}`);
    await page.keyboard.press('Control+A'); await page.keyboard.type('Report edit: keep it up. Strengths: Intake notes. To work on: Callback windows. Next steps: Day 2 calls.');
    await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
    const sfb = ((await get('feedback:' + id)) || {}).summary || {};
    if (sfb.text !== 'Report edit: keep it up.' || sfb.strengths !== 'Intake notes.' || sfb.work !== 'Callback windows.' || sfb.next !== 'Day 2 calls.') fail(`the report's edit should save Sam's summary: ${JSON.stringify(sfb)}`);
    // a share link carries the column, signed out
    const sh = await page.evaluate(async () => { window.__rkNoConfirm = true; return cmRankings.share(); });
    if (!sh || !sh.token) fail(`🔗 Share link should give a token: ${JSON.stringify(sh)}`);
    else {
        const anon = await browser.newContext({ viewport: { width: 1366, height: 768 } });
        const ap = await anon.newPage(); ap.on('pageerror', e => fail(`shared page error: ${e.message}`));
        await ap.goto(new URL('report.html?s=' + sh.token, BASE).href, { waitUntil: 'load' }); await ap.waitForTimeout(1200);
        const pub = await ap.evaluate(() => { const heads = [...document.querySelectorAll('#rkSheet thead th')].map(t => t.textContent.trim()), fi = heads.indexOf("TRAINER'S FEEDBACK");
            const cell = n => { const tr = [...document.querySelectorAll('#rkSheet .rk-row')].find(x => x.children[1].textContent.startsWith(n)); return tr ? tr.children[fi].innerText.trim() : ''; };
            return { fi, rep: cell('Rep Only'), esc: cell('Esc Ape'), els: document.querySelectorAll('#rkSheet .rk-fb script, #rkSheet .rk-fb img').length, xss: window.__rkXss, edit: document.querySelectorAll('.rk-ed').length, fit: document.documentElement.scrollWidth <= innerWidth }; });
        if (pub.fi !== 5 || !/^Only a progress note here\.\s*— Coach Kim/.test(pub.rep)) fail(`the shared report should carry the Trainer's Feedback column: ${JSON.stringify(pub)}`);
        if (!pub.esc.includes('<script>') || pub.els || pub.xss) fail(`the shared report should show the feedback as text: ${JSON.stringify(pub)}`);
        if (pub.edit || !pub.fit) fail(`the shared report stays read-only and fits 1366 wide: ${JSON.stringify(pub)}`);
        await page.evaluate(async t => cmRankings.revoke(t), sh.token);
        await anon.close();
    }

    // the 🏅 Scorecard card says the same
    await toTrainer();
    const same = await page.evaluate((d) => Object.fromEntries([...document.querySelectorAll(`#bs-pt-${d} .sfb-trainer textarea[data-f]`)].map(t => [t.dataset.f, t.value])), dom);
    if (same.text !== 'Report edit: keep it up.' || same.strengths !== 'Intake notes.' || same.next !== 'Day 2 calls.') fail(`the 🏅 Scorecard card should show the summary the report saved: ${JSON.stringify(same)}`);
    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('💬 Summary feedback: saved on the card (drafted, quick picks) and kept trainer-owned on the Worker; every manual feedback on the card with who and when; Send progress opens with it; the trainee sees it on My Performance and in the Progress Log; the Rankings report\'s Trainer\'s Feedback column shows it (filled, empty, escaped) and saves an edit to the same summary; escaped; fits 1366×768.');
    console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
