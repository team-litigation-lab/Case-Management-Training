// @check browser — A trainee's own feedback never shows a CMS answer: the 🗂 CMS case file row and its 🚩 flag name each item by its hint, never the trainer's label that holds the answer
// The Worker grades the trainee's John Doe case (worker-cms-file.js gradeCase) item by item: an item's label is the trainer's
// and carries the answer ("BI: Keystone Mutual, limit $10,000"), its hint is the trainee's ("The BI carrier and its limit").
// A trainee whose read has items missing, wrong and partly right opens 🏅 My Score Card: the Day 1 🗂 CMS case file row
// (js/cm-batch-sheet.js dayParts → fbCols) and its 🚩 flag must hold no label of an item short of full marks, and none of the
// answers' figures (the SOL, the limit, the counsel, the corrected DOB, the report number); they do name the items' hints.
// A trainer opening the same trainee still sees the labels.
const path = require('path'); const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
// answers that are only in the trainer's labels (the trainee's own file below holds none of them)
const ANSWERS = ['$10,000', '02/06/2028', 'Elijah Thorne', '08/14/1991', 'RPD-26-018842', 'Northgate', 'Ruth Calloway', 'KM-26-440871'];

(async () => {
  const M = await import(pathToFileURL(path.join(process.cwd(), 'worker-cms-file.js')).href);
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  let id = '', read = null;
  await page.route('**/api/cms-file', async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    if (b.action === 'mine' || b.action === 'readFor') return route.fulfill({ json: { result: read } });
    if (b.action === 'reportAll') return route.fulfill({ json: { results: read ? { [id]: read } : {}, run: { ok: true, at: new Date().toISOString(), trainees: 1 } } });
    return route.fulfill({ json: {} }); });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const last = 'Cfa' + String(Date.now()).slice(-6).replace(/\d/g, (d) => 'abcdefghij'[d]);
  await signIn(page, 'Nia', last, 'B100926');
  id = await page.evaluate(() => state.traineeId);
  if (!id) fail('sign-in did not complete');
  await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); });
  // the trainee's own file: some of Day 1 right, the date of birth wrong (the BI limit, wrong too, is Day 2's since the
  // Insurance tab moved there), the rest missing
  const fx = { key: id, found: true, username: 'nn', pastedCaseId: 'LSH-2026-MVA-000778', pastedFound: true, cases: [{ id: 'c8', caseId: 'LSH-2026-MVA-000778', pasted: true, clientName: 'John Doe', phase: 'Intake', updatedAt: '2026-12-20T15:00:00Z',
    fields: { clientName: 'John Doe', dateOfLoss: '02/06/2026', sol: '', caseType: 'MVA', profile: { dob: '08/14/1990' }, biClaims: [{ Carrier: 'Keystone Mutual', 'Policy Limits': '$25,000' }], providers: [{ facility: 'Riverton Urgent Care' }], keyedRows: { 'kx-parties': [{ 'Full Name': 'Robert Smith' }] } } }] };
  read = Object.assign(M.gradeCase(fx, { key: id, cf: { caseYear: 2026 }, closed: [1], open: 2, caseId: 'LSH-2026-MVA-000778' }), { at: new Date().toISOString(), readAt: new Date().toISOString() });
  const d1 = (read.days || []).find((d) => d.n === 1);
  const short = d1 ? d1.items.filter((i) => i.pct !== 100) : [];
  const labels = short.map((i) => i.name).filter((n) => n && ANSWERS.some((a) => n.includes(a)));
  if (!labels.length) fail('the fixture has no Day 1 item short of full marks whose label holds an answer (the check proves nothing)');
  if (!short.some((i) => i.wrong)) fail('the fixture has no wrong item');
  // Day 1 passed
  await page.evaluate(async (id) => { const d = DAYS.find((x) => x.cf && x.cf.n === 1);
    const rec = JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'trainee:' + id }) }).then((r) => r.json())).value || '{}');
    rec.dayProgress = Object.assign({}, rec.dayProgress, { [d.id]: { done: true, score: 85, at: new Date().toISOString() } });
    await fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'trainee:' + id, value: JSON.stringify(rec) }) });
    if (window.cmCmsRead) { cmCmsRead.state.mine = null; cmCmsRead.state.mineAt = 0; } }, id);

  const rowsOf = (who) => page.evaluate((who) => {
    document.querySelectorAll('details').forEach((d) => { d.open = true; });
    const rows = [...document.querySelectorAll('tr.bs-fb-it')].filter((tr) => /CMS case file/.test(tr.textContent));
    return { who, rows: rows.map((tr) => tr.textContent), flags: rows.map((tr) => [...tr.querySelectorAll('.bs-flag')].map((f) => f.textContent).join(' ')).join(' ') };
  }, who);

  // ---- the trainee
  await page.evaluate(() => goto('scorecard'));
  await page.waitForFunction(() => [...document.querySelectorAll('tr.bs-fb-it')].some((tr) => /CMS case file/.test(tr.textContent)), null, { timeout: 20000 }).catch(() => {});
  const me = await rowsOf('trainee');
  if (!me.rows.length) fail('the trainee\'s 🏅 Score Card has no 🗂 CMS case file feedback row');
  else {
    const txt = me.rows.join('\n') + '\n' + me.flags;
    const leaks = ANSWERS.filter((a) => txt.includes(a)).concat(labels.filter((l) => txt.includes(l)));
    if (leaks.length) fail(`the trainee's 🗂 CMS case file row or 🚩 flag shows the answer: ${JSON.stringify(leaks)}`);
    const hints = short.map((i) => i.hint).filter(Boolean);
    if (!hints.some((h) => txt.includes(h))) fail('the trainee\'s 🗂 CMS case file row names no item by its hint');
    if (!/🚩/.test(txt)) fail('the trainee\'s 🗂 CMS case file row has no 🚩 flag for the items missing or wrong');
  }

  // ---- a trainer opening the same trainee sees the labels
  await page.evaluate(async (id) => { const rec = JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'trainee:' + id }) }).then((r) => r.json())).value || '{}');
    rec.approved = true; await fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: 'trainee:' + id, value: JSON.stringify(rec) }) }); }, id);
  await page.evaluate(() => { state.isAdmin = true; state.adminPreview = false; state.adminData = null; if (window.cmCmsRead) cmCmsRead.state.at = 0; cmScorecard.refresh(); goto('scorecard'); });
  await page.waitForFunction(() => !!document.querySelector('#scx-scores table td.gs-name'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(1500);
  await page.evaluate((id) => cmScorecard.pick(id), id);
  await page.waitForFunction(() => [...document.querySelectorAll('tr.bs-fb-it')].some((tr) => /CMS case file/.test(tr.textContent)), null, { timeout: 20000 }).catch(() => {});
  const tr = await rowsOf('trainer');
  if (!tr.rows.length) fail('the trainer\'s card has no 🗂 CMS case file feedback row');
  else if (!labels.some((l) => tr.rows.join('\n').includes(l))) fail('the trainer no longer sees the items\' labels (with the answer) on the 🗂 CMS case file row');

  await browser.close();
  if (failures.length) { console.error('CMS feedback answers check FAILED:\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log(`CMS feedback answers check passed: ${labels.length} answer-bearing labels kept from the trainee's 🗂 CMS case file row and 🚩 flag; the trainer sees them`);
})().catch((e) => { console.error(e); process.exit(1); });
