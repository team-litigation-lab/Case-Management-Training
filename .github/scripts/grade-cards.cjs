// @check browser — 📐 Every grader's rubric on the 🏅 Scorecard (js/cm-grade-cards.js) and 🔗 Paste your CMS Case ID (js/cm-cms-case-id.js): 🗂 CMS Grading, 📂 Backup Grading and 🧪 Practice Lab grading render their rubric rows (points, earned, awaiting trainer) for the trainee and the trainer; the paste box validates and saves; the ask shows only to a trainee who finished Day 1's Skill Building without a Case ID
// With stubbed results of every kind:
//   · the AI Grader on Day 1's 🎯 Skill Building (its four parts, with the trainer's score) and on 🧠 Think It Through (no trainer
//     score: "awaiting trainer"), the 📋 Action Plan's required steps, 🔎 Attention to Detail (the work log), the Backup Drive
//     (Day 1's folders; Day 3 as a total only for the trainee, and with worker.js gradeDay's rows in the trainer's report),
//     and the CMS read (worker-cms-file.js's own grader, the pasted Case ID found; core items only: each 5-point item a
//     "💡 Optional" row with no points and no ✗, the day's points its core items' and the documents');
//   · the trainee: the paste box on Day 1's Skill Building refuses "ab", saves "lsh-2026-mva-000777" as LSH-2026-MVA-000777 on
//     their progress and asks the Worker to read their file at once (action "mine", pasted: true); the ask "Paste your CMS Case
//     ID so your John Doe file can be graded" shows only once Day 1's Skill Building is finished, Later closes it, and a
//     trainer is never asked;
//   · 🏅 My Performance and the trainer's card: the three sections, their rows, bold and at least 16px, no sideways scroll at
//     1366×768. SHOT_DIR=<dir> saves grade-cards-trainee.png and grade-cards-trainer.png.
const { chromium } = require('playwright');
const path = require('path'); const { pathToFileURL } = require('url');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const SHOT = process.env.SHOT_DIR || '';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const M = await import(pathToFileURL(path.resolve('worker-cms-file.js')).href);
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  const put = (key, value) => page.evaluate(([key, value]) => fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(value) }) }), [key, value]);
  const get = (key) => page.evaluate(async (key) => JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json())).value || 'null'), key);
  let id = '', mineAsked = [], cmsResult = null;
  await page.route('**/api/cms-file', async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    if (b.action === 'mine') { mineAsked.push(b); return route.fulfill({ json: { result: cmsResult } }); }
    if (b.action === 'reportAll') return route.fulfill({ json: { results: cmsResult ? { [id]: cmsResult } : {}, run: { ok: true, at: new Date().toISOString(), trainees: 1 } } });
    return route.fulfill({ json: {} }); });
  await page.route('**/api/drive', async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    if (b.action === 'reportAll') return route.fulfill({ json: { reports: { [id]: { traineeId: id, connected: true, folder: 'LSH Case Backups', rootUrl: 'https://drive.google.com/drive/folders/F1', setupScore: 100, passed: true, attempts: 1,
      grades: { 3: { score: 66, passed: false, at: '2026-12-20T10:00:00Z', rows: [{ label: 'Lien papers backed up', max: 20, got: 16, notes: ["Riverton's ledger is in 06; it belongs in 04 Bills & Invoices."] }, { label: 'Superseded itemization', max: 16, got: 8, notes: ['The interim itemization is not labeled SUPERSEDED.'] }, { label: 'Drive confirmed', max: 12, got: 12, notes: [] }, { label: 'File names', max: 12, got: 4, notes: ['3 names wrong'] }] } } } } } });
    if (b.action === 'standard') return route.fulfill({ json: { standard: { configured: false } } });
    if (b.action === 'status') return route.fulfill({ json: { drive: { configured: false } } });
    return route.continue(); });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Gina', 'Grade' + tag, 'B100926');
  id = await page.evaluate(() => state.traineeId);
  await put('feedback:' + id, { caseFlow: { 'd1m1-open': { score: 90, comment: 'Clear and complete' } } });   // (the trainer's score, read with the trainee's records)
  await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); });
  if (!(await page.evaluate(() => !!(window.cmGradeCards && window.cmCaseId && window.CM_EVAL_PARTS)))) fail('js/cm-grade-cards.js, js/cm-cms-case-id.js or index.html EVAL_PARTS is not loaded');

  // ---------- 🔗 the ask: only once Day 1's Skill Building is finished, never a trainer ----------
  const blk = await page.evaluate(() => cmCaseId.blockId());
  if (blk !== 'd1m1-open') fail(`Day 1's Skill Building isn't d1m1-open: ${blk}`);
  const ask = () => page.evaluate(() => { cmCaseId.state.prompted = false; try { sessionStorage.removeItem('cm-cid-later'); } catch (e) {} const k = document.getElementById('ktLogin'); if (k) k.remove(); });
  await ask(); await page.waitForTimeout(3200);
  if (await page.evaluate(() => !!document.getElementById('cmCaseIdAsk'))) fail('the ask showed to a trainee who has not finished Day 1\'s Skill Building');
  const subs = { accuracy: 80, presence: 70, risk: 90, efficiency: 60 };
  await page.evaluate(async (subs) => { const g = { v: 1, blocks: { 'd1m1-open': { score: 77, tier: 'Proficient Assistant', subs, at: '2026-12-20T09:00:00Z', tries: 1, gaps: ['The SOL is not on the calendar yet.'] }, 'd2-think-valuation': { score: 64, subs, at: '2026-12-21T09:00:00Z', tries: 2 } }, calls: {} };
    await storeSet('cf-ai-grades', g);
    // (as after a reload: the page's in-memory copy is empty, the grades are only where they're saved)
    delete mem['cf-ai-grades']; }, subs);
  await page.evaluate(() => { state.isAdmin = true; }); await ask(); await page.waitForTimeout(3200);
  if (await page.evaluate(() => !!document.getElementById('cmCaseIdAsk'))) fail('a trainer was asked for a CMS Case ID');
  await page.evaluate(() => { state.isAdmin = false; }); await ask(); await page.waitForTimeout(3200);
  const a1 = await page.evaluate(() => { const m = document.getElementById('cmCaseIdAsk'); const h = m && m.querySelector('h3'); const s = h && getComputedStyle(h); return { on: !!m, t: h ? h.textContent : '', box: !!(m && m.querySelector('.cid-box input')), later: !!(m && m.querySelector('.cid-later')), px: s ? parseFloat(s.fontSize) : 0 }; });
  if (!a1.on) fail('the ask did not show to a trainee who finished Day 1\'s Skill Building without a Case ID');
  else { if (!/Paste your CMS Case ID so your John Doe file can be graded/.test(a1.t)) fail(`the ask says "${a1.t}"`); if (!a1.box || !a1.later) fail('the ask has no paste box or no Later'); if (a1.px < 16) fail(`the ask's title is ${a1.px}px`); }
  // the ask is a dialog: Tab and Shift+Tab stay in it, Escape is Later
  if (a1.on) {
    const inside = [];
    for (const k of ['Tab', 'Tab', 'Tab', 'Tab', 'Shift+Tab', 'Shift+Tab', 'Shift+Tab']) { await page.keyboard.press(k); inside.push(await page.evaluate(() => { const m = document.getElementById('cmCaseIdAsk'); return !!(m && m.contains(document.activeElement)); })); }
    if (inside.some(x => !x)) fail(`Tab left the Case ID ask: ${JSON.stringify(inside)}`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(200);
    if (await page.evaluate(() => !!document.getElementById('cmCaseIdAsk'))) fail('Escape did not close the Case ID ask');
    await page.evaluate(() => cmCaseId.prompt());
  }
  await page.evaluate(() => { const b = document.querySelector('#cmCaseIdAsk .cid-later'); if (b) b.click(); });
  await page.evaluate(() => { cmCaseId.state.prompted = false; }); await page.waitForTimeout(3200);
  if (await page.evaluate(() => !!document.getElementById('cmCaseIdAsk'))) fail('Later did not close the ask for this session');

  // ---------- 🔗 the paste box on Day 1's Skill Building ----------
  await page.evaluate(() => cmTaskLab.openView('d1m1-open', 'task'));
  await page.waitForSelector('.ctl-work .cid-box input', { timeout: 8000 }).catch(() => fail('no 🔗 Paste your CMS Case ID box on Day 1\'s Skill Building'));
  await page.fill('.ctl-work .cid-box input', 'ab'); await page.click('.ctl-work .cid-box .cid-save'); await page.waitForTimeout(400);
  const bad = await page.evaluate(() => ({ st: (document.querySelector('.ctl-work .cid-st') || {}).textContent || '', saved: cmCaseId.get() }));
  if (bad.saved || !/doesn't look like a CMS Case ID/.test(bad.st)) fail(`"ab" was not refused: ${JSON.stringify(bad)}`);
  await page.fill('.ctl-work .cid-box input', ' lsh-2026-mva-000777 '); await page.click('.ctl-work .cid-box .cid-save'); await page.waitForTimeout(1500);
  const saved = await page.evaluate(async () => ({ id: cmCaseId.get(), stored: ((await storeGet('cms-case-id')) || {}).id }));
  if (saved.id !== 'LSH-2026-MVA-000777' || saved.stored !== 'LSH-2026-MVA-000777') fail(`the Case ID wasn't saved on the trainee's progress: ${JSON.stringify(saved)}`);
  if (!mineAsked.some(b => b.pasted === true && b.refresh === true)) fail(`saving didn't ask the Worker to read the file at once: ${JSON.stringify(mineAsked)}`);
  await page.evaluate(() => goto('dashboard'));

  // ---------- the other results ----------
  await page.evaluate(async () => {
    const R = cmCaseFlow.record(); R.notes = R.notes || {}; const N = CM_CF_EXHIBITS.notes['d1m3-a1'], n = N.plan.required.length;
    R.notes['d1m3-a1'] = Object.assign({}, R.notes['d1m3-a1'], { planAt: '2026-12-20T11:00:00Z', planGot: N.plan.required.map((q, i) => i % 2 === 0) });
    await storeSet('case-flow', R);
    state.workLog = (state.workLog || []).concat([{ kind: 'lab', dayId: 11, label: 'Attention to Detail — Cross-Document Accuracy Check', score: 72, at: '2026-12-20T12:00:00Z', subs: { accuracy: 60, presence: 80, risk: 75, efficiency: 90 } }]);
    await storeSet('work-log', state.workLog);
    await storeSet('drive-setup', { score: 100, ok: true, attempts: 1, at: '2026-12-19T10:00:00Z' });
    await storeSet('drive-grades', { 3: { score: 66, passed: false, at: '2026-12-20T10:00:00Z', issues: ["Riverton's ledger is in 06."] } });
    if (typeof cloudSaveNow === 'function') await cloudSaveNow();
  });
  const fx = { key: id, found: true, username: 'gg', pastedCaseId: 'LSH-2026-MVA-000777', pastedFound: true, cases: [{ id: 'c7', caseId: 'LSH-2026-MVA-000777', pasted: true, clientName: 'John Doe', phase: 'Intake', updatedAt: '2026-12-20T15:00:00Z',
    fields: { clientName: 'John Doe', dateOfLoss: '02/16/2026', sol: '', caseType: 'MVA', biClaims: [{ Carrier: 'Keystone Mutual', 'Policy Limits': '$25,000' }], providers: [{ facility: 'Riverton Urgent Care' }], keyedRows: { 'kx-parties': [{ 'Full Name': 'Robert Smith' }] } } }] };
  cmsResult = Object.assign(M.gradeCase(fx, { key: id, cf: { caseYear: 2026 }, closed: [], open: 1, caseId: 'LSH-2026-MVA-000777' }), { at: new Date().toISOString(), readAt: new Date().toISOString() });
  await page.evaluate(() => { if (window.cmCmsRead) { cmCmsRead.state.mine = null; cmCmsRead.state.mineAt = 0; } });

  const read = (who) => page.evaluate((who) => {
    const sec = (k) => document.querySelector(`.gc-sec[data-gc="${k}"]`);
    document.querySelectorAll('.gc-day').forEach(d => { d.open = true; });
    const cards = [...document.querySelectorAll('.gc-card')].map(c => ({ kind: c.dataset.kind, title: (c.querySelector('.gc-h > b') || {}).textContent || '', pts: (c.querySelector('.gc-pts') || {}).textContent || '', rows: [...c.querySelectorAll('tbody tr:not(.gc-sub)')].map(tr => [...tr.children].map(x => x.textContent.trim())) }));
    const th = document.querySelector('.gc-t tbody th'), s = th ? getComputedStyle(th) : null;
    const tiny = [...document.querySelectorAll('.gc-wrap *')].filter(e => e.children.length === 0 && e.textContent.trim() && e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 30)).slice(0, 5);
    return { cms: !!sec('cms'), backup: !!sec('backup'), lab: !!sec('lab'), cmsHead: sec('cms') ? sec('cms').querySelector('.gc-sec-b').textContent : '', backupHead: sec('backup') ? sec('backup').querySelector('.gc-src').innerHTML : '',
      cards, muted: document.querySelectorAll('.gc-muted').length, px: s ? parseFloat(s.fontSize) : 0, w: s ? Number(s.fontWeight) : 0, tiny, sideways: document.documentElement.scrollWidth - innerWidth };
  }, who);
  const check = (R, who) => {
    if (!R.cms || !R.backup || !R.lab) return fail(`${who}: the three sections aren't all there: ${JSON.stringify({ cms: R.cms, backup: R.backup, lab: R.lab })}`);
    const card = (re) => R.cards.find(c => re.test(c.title));
    if (!/LSH-2026-MVA-000777/.test(R.cmsHead) || !/found in CaseWorX/.test(R.cmsHead)) fail(`${who}: 🗂 CMS Grading doesn't show the pasted Case ID found: ${R.cmsHead.slice(0, 200)}`);
    const cms = R.cards.find(c => c.kind === 'CMS');
    if (!cms || cms.rows.length < 15) fail(`${who}: 🗂 CMS Grading has no Day 1 rubric rows: ${cms && cms.rows.length}`);
    // (the wrong entry is Day 1's Date of Loss: the BI limit, wrong in the file too, is Day 2's since the Insurance tab moved there)
    else { const bi = cms.rows.find(r => /Date of Loss/.test(r[0])); if (!bi || bi[1] !== '10' || bi[2] !== '0' || bi[3] !== '✗') fail(`${who}: the Date of Loss row isn't 10 points, 0 earned, ✗: ${JSON.stringify(bi)}`);
      if (who === 'trainer' && !/02\/16\/2026/.test(bi ? bi[4] : '')) fail(`trainer: the Date of Loss row doesn't say what the file reads: ${JSON.stringify(bi)}`);
      if (who === 'trainee' && /02\/06\/2026/.test(bi ? bi[4] : '')) fail(`trainee: the Date of Loss row gives the answer away: ${JSON.stringify(bi)}`);
      // (core items only: a 5-point item is a 💡 Optional row, never points, never ✗; the card's points are the core items')
      const opt = cms.rows.filter(r => /^💡 Optional/.test(r[0]));
      if (opt.length < 10) fail(`${who}: 🗂 CMS Grading doesn't mark the 5-point items "💡 Optional": ${opt.length} rows`);
      if (opt.some(r => r[1] !== 'optional' || r[3] === '✗' || /\d/.test(r[2]))) fail(`${who}: an optional row carries points or a ✗: ${JSON.stringify(opt.find(r => r[1] !== 'optional' || r[3] === '✗' || /\d/.test(r[2])))}`);
      if (cms.rows.some(r => r[1] === '5')) fail(`${who}: a 5-point item is still scored on 🗂 CMS Grading`);
      // (the day's points: its core items at 10, and the course's own documents filed and Case ID logged at 5; no optional item)
      const due = Number((/\/ (\d+) points/.exec(cms.pts || '') || [])[1]), core = cms.rows.filter(r => r[1] === '10').length, docs = cms.rows.filter(r => r[1] === '' && !/^💡/.test(r[0])).length;
      if (core !== 5 || !(due >= 50 && due - 10 * core <= 5 * (docs + 1))) fail(`${who}: Day 1's points aren't its 5 core items' 50 and the documents': "${cms.pts}" (${core} core rows, ${docs} documents)`); }
    const sk = card(/Open John Doe|d1m1-open/i) || R.cards.find(c => c.kind === 'Skill Building');
    if (!sk) fail(`${who}: no 🎯 Skill Building card for Day 1: ${R.cards.map(c => c.title).join(' | ')}`);
    else { const acc = sk.rows.find(r => /Accuracy & Technical Precision/.test(r[0])); if (!acc || acc[1] !== '35' || acc[2] !== '28') fail(`${who}: the AI Grader's Accuracy row isn't 28 of 35: ${JSON.stringify(acc)}`);
      const tr = sk.rows.filter(r => /awaiting trainer/.test(r[2])); if (tr.length) fail(`${who}: the Skill Building's trainer rows say awaiting though the trainer scored 90%: ${JSON.stringify(tr)}`);
      if (!sk.rows.some(r => /in the total/.test(r[2]))) fail(`${who}: the activity's own rubric rows aren't said to be graded as one total`); }
    const th = card(/Think It Through/);
    if (!th) fail(`${who}: no 🧠 Critical Thinking card`); else if (!th.rows.some(r => /awaiting trainer/.test(r[2]))) fail(`${who}: Think It Through's trainer rows don't say awaiting trainer`);
    const ap = R.cards.find(c => c.kind === 'Action Plan'); if (!ap || ap.rows.length < 3 || !ap.rows.some(r => r[3] === '✗') || !ap.rows.some(r => r[3] === '✓')) fail(`${who}: the 📋 Action Plan card hasn't its steps ✓/✗: ${JSON.stringify(ap && ap.rows.slice(0, 3))}`);
    const atd = R.cards.find(c => c.kind === 'Attention to Detail'); if (!atd || !atd.rows.some(r => /Accuracy/.test(r[0]) && r[2] === '21')) fail(`${who}: no 🔎 Attention to Detail card with its parts: ${JSON.stringify(atd)}`);
    const d1 = R.cards.find(c => c.kind === 'Backup' && /firm's folders/.test(c.title)); if (!d1 || !d1.rows.length || d1.rows[0][2] !== '100') fail(`${who}: Day 1's folders aren't 100 of 100: ${JSON.stringify(d1)}`);
    const d3 = R.cards.find(c => c.kind === 'Backup' && /^Day 3/.test(c.title));
    if (!d3) fail(`${who}: no Day 3 Backup File Maintenance card`);
    else if (who === 'trainer') { const lp = d3.rows.find(r => /Lien papers backed up/.test(r[0])); if (!lp || lp[1] !== '20' || lp[2] !== '16' || !/ledger/.test(lp[4])) fail(`trainer: Day 3's drive rows aren't gradeDay's: ${JSON.stringify(lp)}`);
      if (!d3.rows.some(r => /Lien index/.test(r[0]) && /awaiting trainer/.test(r[2]))) fail('trainer: Day 3\'s trainer row (Lien index) isn\'t awaiting trainer'); }
    else if (!d3.rows.some(r => /Lien papers backed up/.test(r[0]) && /in the total/.test(r[2]))) fail(`trainee: Day 3's total-only grade doesn't show the rubric's rows: ${JSON.stringify(d3.rows.slice(0, 3))}`);
    if (!R.muted) fail(`${who}: activities not graded yet aren't muted lines`);
    if (R.px < 16 || R.w < 700) fail(`${who}: the rubric rows are ${R.px}px weight ${R.w}`);
    if (R.tiny.length) fail(`${who}: text under 16px: ${JSON.stringify(R.tiny)}`);
    if (R.sideways > 2) fail(`${who}: the page scrolls sideways by ${R.sideways}px`);
  };

  // ---------- 🏅 My Performance ----------
  await page.evaluate(() => goto('scorecard'));
  await page.waitForSelector('.gc-sec[data-gc="lab"] .gc-card', { timeout: 30000 }).catch(() => {});
  await page.waitForFunction(() => /LSH-2026-MVA-000777/.test((document.querySelector('.gc-sec[data-gc="cms"]') || {}).textContent || '') && document.querySelector('.gc-card[data-kind="CMS"]'), null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(800);
  check(await read('trainee'), 'trainee');
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); const s = document.querySelector('.gc-wrap'); if (s) s.scrollIntoView(); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOT, 'grade-cards-trainee.png') }); }

  // ---------- the trainer's card ----------
  const rec = (await get('trainee:' + id)) || {}; rec.approved = true; await put('trainee:' + id, rec);
  await page.evaluate(() => { state.isAdmin = true; state.adminPreview = false; state.adminData = null; state.driveReportsAt = 0; state.driveReports = {}; if (window.cmCmsRead) cmCmsRead.state.at = 0; cmScorecard.refresh(); goto('scorecard'); });
  await page.waitForFunction(() => !!document.querySelector('#scx-scores table td.gs-name'), null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { if (typeof loadDriveReports === 'function') loadDriveReports(true); });
  await page.evaluate((id) => cmScorecard.pick(id), id);
  await page.waitForFunction(() => /Lien papers backed up/.test((document.querySelector('.gc-sec[data-gc="backup"]') || {}).textContent || '') && document.querySelector('.gc-card[data-kind="CMS"]'), null, { timeout: 30000 }).catch(() => {});
  await page.evaluate((id) => cmScorecard.pick(id), id); await page.waitForTimeout(1500);
  const T = await read('trainer');
  check(T, 'trainer');
  if (!/✓ Linked/.test(T.backupHead) || !/drive\.google\.com\/drive\/folders\/F1/.test(T.backupHead)) fail(`trainer: the Drive link isn't shown with its folder: ${T.backupHead}`);
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); }); await page.waitForTimeout(1500); await page.evaluate(() => { const s = [...document.querySelectorAll('.gc-sec[data-gc="backup"]')].pop(); if (s) { s.querySelectorAll('.gc-day').forEach(d => { d.open = /Day 3/.test(d.textContent); }); window.scrollTo(0, s.getBoundingClientRect().top + scrollY - 70); } }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOT, 'grade-cards-trainer.png') }); }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  console.log('📐 Every grader\'s rubric on the Scorecard (🗂 CMS, 📂 Backup, 🎯/🧪 activities, 🧠 Critical Thinking, 📋 Action Plan, 🔎 Attention to Detail) for the trainee and the trainer; 🔗 the Case ID box validates, saves and reads at once; the ask only for a finished trainee, never a trainer.');
})().catch(e => { console.error(e); process.exit(1); });
