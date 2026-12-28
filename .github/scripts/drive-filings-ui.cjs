// @check browser — 📂 The Backup Drive's day scores show by themselves: each dashboard day card's 📂 chip (the day's Backup % or "still to do: 8 of 11 filed", opening 📂 Backup Grading at that day), the 🏅 Scores sheet's 📂 Backup Drive % and Day % columns, and the Backup Grading card's expected-documents rows (document · folder · ✓ / ✗ / ◐ / ○)
// The Worker grades each day's filings by itself (worker-drive-filings.js, checked against an in-memory Drive by
// drive-filings.mjs); here its results are stubbed, made by its own gradeFilings so they have the Worker's exact shape:
//   · Day 1 open: 8 of its 11 documents on the Drive (the Intake Supplement and the separate HIPAA form left Day 1), 3 still to do; Day 2 closed: one missing, two out of place, one twice;
//   · the trainee's dashboard: the 📂 chip on Day 1's card says "still to do: 8 of 11 filed", Day 2's "Backup <score>%", no
//     chip on a day not graded; bold, at least 16px, inside its card at 1366×768; clicking Day 2's opens 🏅 My Performance
//     at 📂 Backup Grading with Day 2 open;
//   · the trainer: 🏅 Scores shows the trainee's 📂 Backup Drive % (never "No results yet" for it) and Day 1 % / Day 2 %
//     counting the drive ("Drive <n>%"); the trainee's card shows Day 2's expected documents as rubric rows (📁 folder and
//     ✓ filed / ✗ missing / ◐ / ○) under the rubric it was graded with, and "checked <time>".
// SHOT_DIR=<dir> saves drive-chips.png, drive-scores.png and drive-backup-card.png.
// Usage: node .github/scripts/drive-filings-ui.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const path = require('path'); const fs = require('fs'); const { pathToFileURL } = require('url');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const SHOT = process.env.SHOT_DIR || '';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  /* ---------- the Worker's own results, from its own grader ---------- */
  const F = await import(pathToFileURL(path.resolve('worker-drive-filings.js')).href);
  const plan = F.parseFilingPlan(fs.readFileSync('js/cm-case-flow-data.js', 'utf8'), fs.readFileSync('js/cm-case-flow-docs.js', 'utf8'));
  const HOMES = { intake: '01 Clients/Doe-John/01 Intake & Retainer', police: '01 Clients/Doe-John/02 Police, Witness & Video', medical: '01 Clients/Doe-John/03 Medical Records', bills: '01 Clients/Doe-John/04 Bills & Invoices',
    insurance: '01 Clients/Doe-John/05 Insurance, Demands & Negotiation', liens: '01 Clients/Doe-John/06 Liens & Reimbursement', settlement: '01 Clients/Doe-John/07 Wages & Costs', property: '01 Clients/Doe-John/08 Property Damage', litigation: '01 Clients/Doe-John/09 Litigation & ADR' };
  const fake = (list, how) => {
    const S = { copyOf: (id) => { const h = how[id]; if (h === 'none') return null; const d = list.find((x) => x.id === id);
      return { id: 'f-' + id, name: h === 'name' ? 'scan 0041.pdf' : `LSH-2026-MVA-000041_Doe-John_X_2026-11-03.pdf`, path: h === 'folder' ? HOMES.liens : HOMES[d.folder] }; },
      where: () => ({}), readingOf: () => null };
    const saved = list.filter((d) => how[d.id] !== 'none').map((d) => ({ docId: d.id, id: 'f-' + d.id })).concat(list.filter((d) => how[d.id] === 'twice').map((d) => ({ docId: d.id, id: 'f2-' + d.id })));
    const N = { byFile: Object.fromEntries(list.map((d) => ['f-' + d.id, how[d.id] === 'name' ? { ok: false, scored: true, want: `LSH-2026-MVA-000041_Doe-John_${d.cms}_2026-11-03.pdf`, parts: ['Case ID', 'Type'] } : { ok: true }])) };
    return { S, rec: { saved }, N };
  };
  const one = (() => { const how = {}; plan[1].slice(-3).forEach((d) => { how[d.id] = 'none'; }); const x = fake(plan[1], how);
    const row = F.gradeFilings(1, plan[1], x.S, x.rec, x.N, { open: true, homes: HOMES });
    return { score: row.filings.score, passed: false, rows: [row], dims: { compliance: row.filings.score }, issues: row.notes, filings: F.filingsBrief(row.filings), at: row.filings.at }; })();
  const two = (() => { const [a, b, c, d] = plan[2]; const x = fake(plan[2], { [a.id]: 'none', [b.id]: 'folder', [c.id]: 'name', [d.id]: 'twice' });
    const row = F.gradeFilings(2, plan[2], x.S, x.rec, x.N, { open: false, homes: HOMES });
    const rows = [{ label: 'Backup matches the CMS', max: 20, got: 18, notes: [] }, { label: 'Superseded versions', max: 16, got: 16, notes: [] }, { label: 'Demand Package placed', max: 12, got: 12, notes: [] }, row, { label: 'File names', max: 12, got: 11, notes: ['🏷 One name isn\'t the firm\'s way.'] }];
    const got = rows.reduce((t, r) => t + r.got, 0), max = rows.reduce((t, r) => t + r.max, 0);
    return { score: Math.min(99, Math.round(100 * got / max)), passed: true, rows, dims: {}, issues: row.notes, filings: F.filingsBrief(row.filings), at: row.filings.at, names: { got: 11, max: 12, wrong: 1 } }; })();
  const brief = (g) => ({ score: g.score, passed: g.passed, at: g.at, issues: g.issues, filings: g.filings });

  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  const put = (key, value) => page.evaluate(([key, value]) => fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(value) }) }), [key, value]);
  const get = (key) => page.evaluate(async (key) => JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json())).value || 'null'), key);
  let id = '';
  await page.route('**/api/drive', async (route) => { let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    if (b.action === 'reportAll') return route.fulfill({ json: { reports: { [id]: { traineeId: id, connected: true, folder: 'LSH Case Backups', rootUrl: 'https://drive.google.com/drive/folders/F1', setupScore: 100, passed: true, attempts: 1, checkedAt: one.at, grades: { 1: one, 2: two } } } } });
    if (b.action === 'standard') return route.fulfill({ json: { standard: { configured: false } } });
    if (b.action === 'status') return route.fulfill({ json: { drive: { configured: false } } });
    return route.continue(); });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Dana', 'Drive' + tag, 'B100926');
  id = await page.evaluate(() => state.traineeId);
  { const r = (await get('trainee:' + id)) || {}; r.approved = true; await put('trainee:' + id, r); }
  await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(1500);
  if (!(await page.evaluate(() => !!window.cmDriveChip))) fail('js/cm-drive-day-chip.js is not loaded');

  /* ---------- the trainee's dashboard: the 📂 chips ---------- */
  // (what the Worker writes on the trainee's progress: worker-drive-progress.js, each day's grade with its filings in short)
  await page.evaluate(async ([g1, g2]) => {
    const d = DAYS.filter(x => x.cf); state.progress = Object.assign({}, state.progress, { [d[0].id]: { lastSlide: 3 }, [d[1].id]: { done: true, score: 88, history: [{ score: 88, passed: true }] } });
    await storeSet('drive-grades', { 1: g1, 2: g2 });
    if (typeof cloudSaveNow === 'function') await cloudSaveNow();
    window.dispatchEvent(new CustomEvent('cm-drive-graded'));
    document.querySelectorAll('.overlay, #ktLogin').forEach(n => { if (/ktLogin/.test(n.id)) n.remove(); });
    goto('dashboard'); render();
  }, [brief(one), brief(two)]);
  await page.waitForFunction(() => document.querySelectorAll('.module-card .cm-ddc').length >= 2, null, { timeout: 10000 }).catch(() => {});
  const chips = await page.evaluate(() => DAYS.filter(d => d.cf).map(d => { const c = document.getElementById('module-' + d.id), x = c && c.querySelector('.cm-ddc');
    if (!x) return { n: d.cf.n, none: true };
    const b = x.getBoundingClientRect(), cb = c.getBoundingClientRect(), s = getComputedStyle(x);
    return { n: d.cf.n, text: x.textContent.replace(/\s+/g, ' ').trim(), px: parseFloat(s.fontSize), w: Number(s.fontWeight), inside: b.left >= cb.left - 1 && b.right <= cb.right + 1 && b.top >= cb.top - 1 && b.bottom <= cb.bottom + 1, clipped: x.scrollWidth > x.clientWidth + 1 || x.scrollHeight > x.clientHeight + 1, visible: b.width > 0 && b.height > 0 }; }));
  const c1 = chips.find(c => c.n === 1), c2 = chips.find(c => c.n === 2), c3 = chips.find(c => c.n === 3);
  if (!c1 || c1.none || !/still to do: 8 of 11 filed/.test(c1.text)) fail(`Day 1's card should show "📂 still to do: 8 of 11 filed": ${JSON.stringify(c1)}`);
  if (!c2 || c2.none || c2.text !== `📂 Backup ${two.score}%`) fail(`Day 2's card should show "📂 Backup ${two.score}%": ${JSON.stringify(c2)}`);
  if (!c3 || !c3.none) fail(`Day 3, not graded, should have no 📂 chip: ${JSON.stringify(c3)}`);
  [c1, c2].filter(c => c && !c.none).forEach(c => { if (c.px < 16 || c.w < 700) fail(`Day ${c.n}'s chip is ${c.px}px weight ${c.w}`); if (!c.inside || c.clipped || !c.visible) fail(`Day ${c.n}'s chip is clipped or outside its card at 1366×768: ${JSON.stringify(c)}`); });
  const side = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  if (side > 2) fail(`the dashboard scrolls sideways by ${side}px`);
  if (SHOT) { await page.evaluate(() => { const c = document.querySelector('.module-card'); if (c) window.scrollTo(0, c.getBoundingClientRect().top + scrollY - 260); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOT, 'drive-chips.png') }); }
  // the chip opens 🏅 My Performance at 📂 Backup Grading, Day 2 open
  await page.evaluate(() => { const c = document.querySelector('.module-card .cm-ddc[data-day="2"]'); if (c) c.click(); });
  await page.waitForFunction(() => { const d = document.querySelector('.gc-sec[data-gc="backup"] details.gc-day[data-day="2"]'); return d && d.open; }, null, { timeout: 20000 }).catch(() => {});
  const opened = await page.evaluate(() => ({ view: state.view, open: !!(document.querySelector('.gc-sec[data-gc="backup"] details.gc-day[data-day="2"]') || {}).open }));
  if (opened.view !== 'scorecard' || !opened.open) fail(`clicking Day 2's chip should open 🏅 My Performance at 📂 Backup Grading, Day 2 open: ${JSON.stringify(opened)}`);

  // Day 1's chip opens Day 1, not the last graded day, and keeps it open when the card is redrawn (the records read after the
  // card is first drawn redraw it: js/cm-rank-share.js load → render)
  await page.evaluate(() => { goto('dashboard'); });
  await page.waitForFunction(() => !!document.querySelector('.module-card .cm-ddc[data-day="1"]'), null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => { const c = document.querySelector('.module-card .cm-ddc[data-day="1"]'); if (c) c.click(); });
  await page.waitForFunction(() => { const d = document.querySelector('.gc-sec[data-gc="backup"] details.gc-day[data-day="1"]'); return d && d.open; }, null, { timeout: 20000 }).catch(() => {});
  await page.evaluate(() => typeof render === 'function' && render()); await page.waitForTimeout(600);
  const one1 = await page.evaluate(() => { const q = n => !!(document.querySelector(`.gc-sec[data-gc="backup"] details.gc-day[data-day="${n}"]`) || {}).open; return { view: state.view, d1: q(1), d2: q(2) }; });
  if (one1.view !== 'scorecard' || !one1.d1 || one1.d2) fail(`clicking Day 1's chip should open 📂 Backup Grading at Day 1 (not Day 2), and keep it open after a redraw: ${JSON.stringify(one1)}`);

  /* ---------- the trainer: 🏅 Scores ---------- */
  await page.evaluate(() => { state.isAdmin = true; state.adminPreview = false; state.adminData = null; state.driveReportsAt = 0; state.driveReports = {}; cmScorecard.refresh(); goto('scorecard'); });
  await page.waitForFunction(() => !!document.querySelector('#scx-scores table td.gs-name'), null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(800);
  const S = await page.evaluate((name) => {
    const t = document.querySelector('#scx-scores table'); if (!t) return null;
    const hr = [...t.querySelectorAll('thead tr')].pop(), head = hr ? [...hr.children].map(th => th.textContent.trim()) : [];
    const row = [...t.querySelectorAll('tbody tr')].find(tr => (tr.querySelector('td.gs-name') || {}).textContent && tr.querySelector('td.gs-name').textContent.includes(name));
    const cells = row ? [...row.children].map(td => td.textContent.replace(/\s+/g, ' ').trim()) : [];
    const none = (document.querySelector('#scx-scores') || document.body).textContent.match(/No results yet:[^.]*\./);
    return { head, cells, none: none ? none[0] : '' };
  }, 'Drive' + tag);
  if (!S || !S.cells.length) fail(`🏅 Scores has no row for the trainee: ${JSON.stringify(S && S.head)}`);
  else {
    const col = (re) => S.cells[S.head.findIndex(h => re.test(h))] || '';
    // (the 📂 Backup Drive items: Day 1's folders 100% (the report's setupScore), Day 1's filings, Day 2's Backup grade)
    const want = Math.round((100 + one.score + two.score) / 3), day1 = Math.round((100 + one.score) / 2);
    if (!new RegExp(`^${want}%`).test(col(/Backup Drive %/))) fail(`🏅 Scores' 📂 Backup Drive % should be ${want}% (Day 1's folders 100%, Day 1's filings ${one.score}%, Day 2 ${two.score}%): "${col(/Backup Drive %/)}" in ${JSON.stringify(S.head)}`);
    if (/Backup Drive/.test(S.none)) fail(`🏅 Scores says "${S.none}" for a trainee whose drive was checked`);
    if (!new RegExp(`Drive ?${day1}%`).test(col(/Day 1 %|D1 %|^Day 1/))) fail(`Day 1 % should count Day 1's Backup scores (the folders 100% and the filings ${one.score}%: Drive ${day1}%): "${col(/Day 1/)}"`);
    if (!new RegExp(`Drive ?${two.score}%`).test(col(/Day 2 %|D2 %|^Day 2/))) fail(`Day 2 % should count Day 2's Backup score (Drive ${two.score}%): "${col(/Day 2/)}"`);
  }
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); const t = document.querySelector('#scx-scores'); if (t) window.scrollTo(0, t.getBoundingClientRect().top + scrollY - 70); }); await page.waitForTimeout(300); await page.screenshot({ path: path.join(SHOT, 'drive-scores.png') }); }

  /* ---------- the trainee's card: 📂 Backup Grading, the expected documents as rubric rows ---------- */
  await page.evaluate(() => { if (typeof loadDriveReports === 'function') loadDriveReports(true); });
  await page.evaluate((id) => cmScorecard.pick(id), id);
  await page.waitForFunction(() => /Day 2 filings/.test((document.querySelector('.gc-sec[data-gc="backup"]') || {}).textContent || ''), null, { timeout: 30000 }).catch(() => {});
  await page.evaluate((id) => cmScorecard.pick(id), id); await page.waitForTimeout(1200);
  const B = await page.evaluate(() => {
    const sec = [...document.querySelectorAll('.gc-sec[data-gc="backup"]')].pop(); if (!sec) return null;
    sec.querySelectorAll('.gc-day').forEach(d => { d.open = true; });
    const card = [...sec.querySelectorAll('.gc-card')].map(c => ({ title: (c.querySelector('.gc-h > b') || {}).textContent || '', sub: (c.querySelector('.gc-subl') || {}).textContent || '',
      heads: [...c.querySelectorAll('tr.gc-sub th')].map(x => x.textContent), rows: [...c.querySelectorAll('tbody tr:not(.gc-sub)')].map(tr => [...tr.children].map(x => x.textContent.trim())) }));
    const th = sec.querySelector('.gc-t tbody th'), s = th ? getComputedStyle(th) : null;
    const tiny = [...sec.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim() && e.offsetParent && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent.trim().slice(0, 30)).slice(0, 5);
    return { card, px: s ? parseFloat(s.fontSize) : 0, w: s ? Number(s.fontWeight) : 0, tiny, side: document.documentElement.scrollWidth - innerWidth };
  });
  const d2 = B && B.card.find(c => /^Day 2/.test(c.title)), d1 = B && B.card.find(c => /Day 1 filings/.test(c.title));
  if (!d2) fail(`📂 Backup Grading has no Day 2 card: ${JSON.stringify(B && B.card.map(c => c.title))}`);
  else {
    const docs = d2.rows.filter(r => /📁/.test(r[4] || ''));
    if (docs.length !== plan[2].length) fail(`Day 2's card should list its ${plan[2].length} expected documents as rows: ${docs.length}`);
    const [a, b, c, d] = plan[2];
    const mark = (doc) => (docs.find(r => r[0].includes(doc.id)) || [])[3];
    if (mark(a) !== '✗' || mark(b) !== '◐' || mark(c) !== '◐' || mark(d) !== '◐' || !docs.some(r => r[3] === '✓')) fail(`Day 2's rows should mark ✗ missing, ◐ folder, ◐ name, ◐ twice and ✓ filed: ${[a, b, c, d].map(x => `${x.id} ${mark(x)}`).join(', ')}`);
    if (!/📁 06 Liens/.test((docs.find(r => r[0].includes(b.id)) || [])[4] || '') && !/not 0\d|06 Liens/.test((docs.find(r => r[0].includes(b.id)) || [])[4] || '')) fail(`the wrong-folder row should say where it is: ${JSON.stringify(docs.find(r => r[0].includes(b.id)))}`);
    if (!d2.heads.some(h => /Day 2 filings/.test(h) && /on the Drive/.test(h) && /named the firm's way/.test(h))) fail(`Day 2's card should head its documents with the rubric used: ${JSON.stringify(d2.heads)}`);
    if (!d2.rows.some(r => /How it's scored/.test(r[0]) && /still to do/.test(r[4]))) fail('Day 2\'s card should say how the filings are scored (the rubric sent with the result)');
    if (!d2.rows.some(r => /Superseded versions/.test(r[0]))) fail('Day 2\'s card should keep Backup File Maintenance\'s rows beside the filings');
    if (!/checked /.test(d2.sub)) fail(`Day 2's card should say when the drive was checked: "${d2.sub}"`);
  }
  if (!d1) fail('📂 Backup Grading has no Day 1 filings card');
  else if (!d1.rows.some(r => r[3] === '○' && /still to do/.test(r[2])) || !/still to do: 8 of 11 filed/.test(d1.sub)) fail(`Day 1's open-day documents should be ○ still to do: ${JSON.stringify(d1.rows.slice(-4))} "${d1.sub}"`);
  if (B && (B.px < 16 || B.w < 700)) fail(`the rubric rows are ${B.px}px weight ${B.w}`);
  if (B && B.tiny.length) fail(`📂 Backup Grading has text under 16px: ${JSON.stringify(B.tiny)}`);
  if (B && B.side > 2) fail(`the card scrolls sideways by ${B.side}px`);
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); const s = [...document.querySelectorAll('.gc-sec[data-gc="backup"]')].pop(); if (s) { s.querySelectorAll('.gc-day').forEach(d => { d.open = d.dataset.day === '2'; });
      const h = [...s.querySelectorAll('tr.gc-sub')].find(x => /Day 2 filings/.test(x.textContent)); window.scrollTo(0, (h || s).getBoundingClientRect().top + scrollY - 260); } }); await page.waitForTimeout(400); await page.screenshot({ path: path.join(SHOT, 'drive-backup-card.png') }); }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  console.log(`📂 The Backup Drive's day scores show by themselves: the day cards' chips (Day 1 "${c1.text}", Day 2 "${c2.text}") open Backup Grading; 🏅 Scores counts the drive in 📂 Backup Drive % and each Day %; the card lists each day's expected documents ✓ / ✗ / ◐ / ○ under the rubric used.`);
})().catch(e => { console.error(e); process.exit(1); });
