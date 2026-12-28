// @check browser — 📂 The Backup Drive required on Day 1 (js/cm-drive-required.js) and the CMS read on the 🏅 Scorecard (js/cm-cms-read.js): Day 1's activities open 🔗 Link Backup until the drive is linked, then open by themselves; trainers are never blocked; 🏅 Scores shows 📂 Drive link and the 🗂 CMS file % from the CMS read
// With the Backup Drive switched on (the Worker's /api/drive answers stubbed with page.route: "standard" configured,
// "status" a drive not linked; CMDrive.status stubbed the same), as a trainee:
//   1. a Day 1 activity (the Case Plan) opened through cmTaskLab.openView and through the deck card's cmTaskLab.open
//      doesn't open: 🔗 Link Backup opens with "Link your Backup Drive first: every practical activity files to it" on
//      top (bold, at least 16px) and the paste box in its foot bar;
//   2. Day 1's own Backup Drive set-up (d1m1-drive) opens; a Day 2 activity opens;
//   3. the drive linked (the status turns connected): the Case Plan opens by itself and the window closes; one whose Link
//      window was closed first (dismissed) is dropped, never opened later;
//   4. the Backup Drive not switched on: nothing is blocked; a trainer (state.isAdmin) is never blocked.
// Then as a trainer on 🏅 Scorecard, with /api/drive reportAll and /api/cms-file reportAll stubbed (the CMS read made by
// worker-cms-file.js's own grader from a John Doe case): the 📂 Drive link column says "✓ Linked: <folder> ↗" with the
// folder's link, or "✗ Not linked"; the 🗂 CMS file % is graded from the read, not "not done yet"; a trainee with no John Doe
// case says "no John Doe case in the CMS yet"; the trainee's card lists the CMS items, bold and at least 16px.
// SHOT_DIR=<dir> saves screenshots (1366×768) of the gate and the Scorecard.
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
  const STD = ['01 Clients', '01 Clients/Doe-John', '01 Clients/Doe-John/01 Intake & Retainer'];
  let configured = true, linked = false, ids = {};
  await page.route('**/api/drive', async (route) => {
    let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    const a = b.action || 'status';
    if (a === 'standard') return route.fulfill({ json: { standard: { configured, shareWith: 'svc@example.iam.gserviceaccount.com', root: 'LSH Case Backups', standard: STD, why: {} } } });
    if (a === 'reportAll') return route.fulfill({ json: { reports: { [ids.ann]: { traineeId: ids.ann, connected: true, folder: 'LSH Case Backups', rootUrl: 'https://drive.google.com/drive/folders/FOLDER123', email: 'ann@example.com' }, [ids.bob]: { traineeId: ids.bob, connected: false } } } });
    if (a === 'status') return route.fulfill({ json: { drive: { configured, connected: linked, standard: STD, root: 'LSH Case Backups' } } });
    return route.continue();
  });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const tag = String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Ann', 'Gate' + tag, 'B100926');
  ids.ann = await page.evaluate(() => state.traineeId);
  const setDrive = (D) => page.evaluate((D) => { window.__D = D; if (window.CMDrive) CMDrive.status = () => window.__D; }, D);
  await setDrive({ configured: true, connected: false, root: 'LSH Case Backups', standard: STD });
  if (!(await page.evaluate(() => !!window.cmDriveRequired))) fail('js/cm-drive-required.js is not loaded');

  // 1. blocked
  const r1 = await page.evaluate(() => { state.isAdmin = false; state.adminPreview = false; const ok = cmTaskLab.openView('d1m4-a2', 'task'); return { ok, lab: !!state.taskLab }; });
  await page.waitForTimeout(500);
  const g1 = await page.evaluate(() => { const h = document.getElementById('cmBackupLink'), g = h && h.querySelector('[data-bkl-gate]'); const s = g && getComputedStyle(g);
    return { open: !!h, line: g ? g.textContent.trim() : '', px: s ? parseFloat(s.fontSize) : 0, w: s ? Number(s.fontWeight) : 0, top: g && h ? g.getBoundingClientRect().top < h.querySelector('.bkl-status').getBoundingClientRect().top : false, paste: !!(h && h.querySelector('.bkl-foot [data-bkl-link]')) }; });
  if (r1.ok || r1.lab) fail(`a Day 1 activity opened with the drive not linked: ${JSON.stringify(r1)}`);
  if (!g1.open) fail('🔗 Link Backup did not open in the activity\'s place');
  else {
    if (!/Link your Backup Drive first: every practical activity files to it/.test(g1.line)) fail(`the gate's line is missing or wrong: "${g1.line}"`);
    if (g1.px < 16 || g1.w < 700) fail(`the gate's line is ${g1.px}px weight ${g1.w}, not bold 16px`);
    if (!g1.top) fail('the gate\'s line is not on top of the window');
    if (!g1.paste) fail('no paste box in the Link window\'s foot bar');
  }
  if (SHOT) await page.screenshot({ path: path.join(SHOT, 'day1-gate.png') });
  // the deck card's ▶ Start goes through cmTaskLab.open
  await page.evaluate(() => CMBackupLink.close());
  // (dismissed, the drive still not linked: the activity waiting on it is dropped, so it never opens by itself later)
  if (await page.evaluate(() => !!cmDriveRequired.state.pending)) fail('closing the Link window left the gated activity pending: it would open by itself later');
  const r1b = await page.evaluate(() => { const d = DAYS.find(x => x.cf && x.cf.n === 1); const li = d.lessons.findIndex(l => l.cf && l.cf.block.kind === 'activity' && !['d1m1-drive', 'd1m4-a2'].includes(l.cf.block.id)); if (li < 0) return { none: true }; cmTaskLab.open(d.id, li); return { lab: !!state.taskLab, gate: !!document.querySelector('#cmBackupLink [data-bkl-gate]') }; });
  if (r1b.none) fail('Day 1 has no other activity to open'); else if (r1b.lab || !r1b.gate) fail(`the deck card's ▶ Start isn't gated: ${JSON.stringify(r1b)}`);
  await page.evaluate(() => CMBackupLink.close());

  // 2. the set-up activity and Day 2 open
  const r2 = await page.evaluate(() => { const a = cmTaskLab.openView('d1m1-drive', 'task'); const ta = state.taskLab; goto('dashboard');
    const d2 = DAYS.find(x => x.cf && x.cf.n === 2), li = d2.lessons.findIndex(l => l.cf && l.cf.block.kind === 'activity'); cmTaskLab.open(d2.id, li); const tb = !!state.taskLab; goto('dashboard');
    return { setup: a && !!ta, day2: tb, gate: !!document.getElementById('cmBackupLink') }; });
  if (!r2.setup) fail('Day 1\'s Backup Drive set-up (d1m1-drive) did not open: it is where the trainee links');
  if (!r2.day2) fail('a Day 2 activity was blocked');
  if (r2.gate) fail('the Link window opened for the set-up activity or Day 2');

  // 3. linked: the activity opens by itself
  await page.evaluate(() => cmTaskLab.openView('d1m4-a2', 'task'));
  await page.waitForTimeout(300);
  linked = true; await setDrive({ configured: true, connected: true, folderName: 'LSH Case Backups', root: 'LSH Case Backups', standard: STD });
  await page.waitForFunction(() => !!state.taskLab, null, { timeout: 5000 }).catch(() => fail('the Case Plan did not open once the drive was linked'));
  const r3 = await page.evaluate(() => ({ id: state.taskLab && DAYS.find(d => d.id === state.taskLab.dayId).lessons[state.taskLab.li].cf.block.id, gate: !!document.getElementById('cmBackupLink') }));
  if (r3.id !== 'd1m4-a2') fail(`the activity that opened is ${r3.id}, not the Case Plan`);
  if (r3.gate) fail('the Link window stayed open after the drive was linked');
  await page.evaluate(() => goto('dashboard'));

  // 4. not switched on; a trainer
  await setDrive({ configured: false });
  if (!(await page.evaluate(() => { const ok = cmTaskLab.openView('d1m4-a2', 'task'); const t = !!state.taskLab; goto('dashboard'); return ok && t; }))) fail('a Day 1 activity was blocked where the Backup Drive is not switched on');
  await setDrive({ configured: true, connected: false });
  if (!(await page.evaluate(() => { state.isAdmin = true; const ok = cmTaskLab.openView('d1m4-a2', 'task'); const t = !!state.taskLab; goto('dashboard'); state.isAdmin = false; return ok && t; }))) fail('a trainer was blocked by the Day 1 Drive gate');
  if (await page.evaluate(() => !!document.getElementById('cmBackupLink'))) fail('the Link window opened for a trainer or with the Drive switched off');

  // 5. the trainer's 🏅 Scorecard: 📂 Drive link and 🗂 CMS file %
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  const p2 = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  p2.on('pageerror', e => fail(`page error (2): ${e.message}`));
  await p2.goto(BASE, { waitUntil: 'load' }); await p2.waitForTimeout(800);
  await signIn(p2, 'Bob', 'Gate' + tag, 'B100926');
  ids.bob = await p2.evaluate(() => state.traineeId);
  await p2.close();
  const put = (key, value) => page.evaluate(([key, value]) => fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(value) }) }), [key, value]);
  const get = (key) => page.evaluate(async (key) => JSON.parse((await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json())).value || 'null'), key);
  for (const id of [ids.ann, ids.bob]) { const rec = (await get('trainee:' + id)) || {}; rec.approved = true; await put('trainee:' + id, rec); }
  const content = { caseType: 'MVA', dateOfLoss: '02/16/2026', solBar: '02/06/2028',   // a wrong Date of Loss, a right SOL (Day 1's core items; the BI limit is Day 2's now)
    html: { bi: '<div class="pdf-card"><div><label>Carrier</label><div contenteditable="true">Keystone Mutual</div></div><div><label>Policy Limits</label><div contenteditable="true">$25,000</div></div></div>', facs: '<tr><td><div>Riverton Urgent Care</div></td></tr>' }, keyed: { 'kx-parties': { html: '<div>Robert Smith</div><div>Kevin Alvarez</div>' } } };
  const annRes = Object.assign(M.gradeCase({ key: ids.ann, found: true, username: 'agate', cases: [{ id: 'c1', caseId: 'LSH-2026-MVA-000777', clientName: 'John Doe', phase: 'Intake', updatedAt: '2026-12-20T15:00:00Z', content }] }, { key: ids.ann, cf: { caseYear: 2026 }, closed: [], open: 1 }), { at: new Date().toISOString(), readAt: new Date().toISOString() });
  const bobRes = Object.assign(M.gradeCase({ key: ids.bob, found: true, username: 'bgate', cases: [] }, { key: ids.bob, cf: { caseYear: 2026 }, closed: [], open: 1 }), { at: new Date().toISOString() });
  if (!(annRes.pct > 0 && annRes.pct < 100)) fail(`the stub's CMS read isn't a partial grade: ${annRes.pct}`);
  await page.route('**/api/cms-file', (route) => route.fulfill({ json: { results: { [ids.ann]: annRes, [ids.bob]: bobRes }, run: { ok: true, at: new Date().toISOString(), last: new Date().toISOString(), trainees: 2 } } }));
  await page.evaluate(() => { state.isAdmin = true; state.adminPreview = false; state.adminData = null; state.driveReportsAt = 0; state.driveReports = {}; cmDriveRequired.state.repAsked = 0; cmCmsRead.state.at = 0; if (window.cmScorecard) cmScorecard.refresh(); goto('scorecard'); });   // (what step 4's trainer moment read before the stubs had both trainees: read again)
  await page.waitForFunction(() => !!document.querySelector('#scx-scores table td.gs-name'), null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => { if (window.cmScorecard && cmScorecard.batch) cmScorecard.batch('B100926'); });
  await page.waitForFunction((ids) => { const t = document.querySelector('#scx-scores table'); return t && [...t.querySelectorAll('td.gs-name')].some(td => td.textContent.includes('Ann Gate')) && [...t.querySelectorAll('thead th')].some(th => /Drive link/.test(th.textContent)) && /Linked/.test(t.textContent) && /\d+%/.test(t.textContent); }, ids, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(2500);
  const sc = await page.evaluate(() => {
    const t = document.querySelector('#scx-scores table'); if (!t) return null;
    const head = [...t.querySelectorAll('tr.gs-head th')].map(th => th.textContent.trim());
    const rows = [...t.querySelectorAll('tbody tr')].map(tr => [...tr.querySelectorAll('td')].map(td => ({ t: td.textContent.trim(), a: (td.querySelector('a') || {}).href || '', px: parseFloat(getComputedStyle(td).fontSize), w: Number(getComputedStyle(td).fontWeight) })));
    return { head, rows, sideways: document.documentElement.scrollWidth - innerWidth };
  });
  if (!sc) fail('no 🏅 Scores table on the Scorecard');
  else {
    const dl = sc.head.indexOf('📂 Drive link'), cm = sc.head.indexOf('🗂 CMS file %');
    const ann = sc.rows.find(r => r[0] && r[0].t.includes('Ann Gate' + tag)), bob = sc.rows.find(r => r[0] && r[0].t.includes('Bob Gate' + tag));
    if (dl < 0) fail(`no 📂 Drive link column: ${JSON.stringify(sc.head)}`);
    else {
      if (!ann || !/✓ Linked: LSH Case Backups ↗/.test(ann[dl].t) || ann[dl].a !== 'https://drive.google.com/drive/folders/FOLDER123') fail(`Ann's Drive link cell is wrong: ${JSON.stringify(ann && ann[dl])}`);
      if (!bob || !/Not linked/.test(bob[dl].t)) fail(`Bob's Drive link cell doesn't say Not linked: ${JSON.stringify(bob && bob[dl])}`);
      if (ann && (ann[dl].px < 16 || ann[dl].w < 700)) fail(`the Drive link cell is ${ann[dl].px}px weight ${ann[dl].w}, not bold 16px`);
    }
    if (cm < 0) fail(`no 🗂 CMS file % column: ${JSON.stringify(sc.head)}`);
    else {
      if (!ann || !/^\d+%$/.test(ann[cm].t) || ann[cm].t === '100%') fail(`Ann's 🗂 CMS file % isn't graded from the CMS read (a partial file): ${JSON.stringify(ann && ann[cm])}`);   // (the day's areas averaged, with 📤 documents filed: cm-cms-file.js)
      if (!bob || !/no John Doe case in the CMS yet/.test(bob[cm].t)) fail(`Bob's 🗂 CMS file % doesn't say there's no John Doe case: ${JSON.stringify(bob && bob[cm])}`);
    }
  }
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); }); await page.screenshot({ path: path.join(SHOT, 'scorecard.png') }); }
  // the trainee's card: the CMS items, what is wrong
  await page.evaluate((id) => cmScorecard.pick(id), ids.ann);
  await page.waitForTimeout(1500);
  // (🗂 CMS Grading, js/cm-grade-cards.js, on the card: the case read and each rubric item)
  const card = await page.evaluate(() => {
    const sec = [...document.querySelectorAll('.gc-sec[data-gc="cms"]')].pop(); if (!sec) return null;
    sec.querySelectorAll('.gc-day').forEach(d => { d.open = true; });
    const rows = [...sec.querySelectorAll('.gc-t tbody tr')].map(tr => tr.textContent.replace(/\s+/g, ' ').trim());
    const cell = sec.querySelector('.gc-t tbody th'), s = cell ? getComputedStyle(cell) : null;
    return { src: sec.querySelector('.gc-sec-b').textContent, rows, px: s ? parseFloat(s.fontSize) : 0, w: s ? Number(s.fontWeight) : 0 };
  });
  if (!card) fail('no 🗂 CMS Grading section on the trainee\'s card');
  else {
    if (!/LSH-2026-MVA-000777/.test(card.src)) fail(`the section doesn't say which CMS case it read: ${card.src}`);
    if (!card.rows.some(t => /Date of Loss/.test(t) && /02\/16\/2026/.test(t))) fail(`the wrong Date of Loss isn't listed with what it reads: ${JSON.stringify(card.rows.slice(0, 6))}`);
    if (card.px < 16 || card.w < 700) fail(`the items are ${card.px}px weight ${card.w}, not bold 16px`);
  }
  if (SHOT) { await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); }); await page.evaluate(() => { const s = [...document.querySelectorAll('.gc-sec[data-gc="cms"]')].pop(); if (s) s.querySelectorAll('.gc-day').forEach(d => { d.open = true; }); }); await page.waitForTimeout(300); await page.locator('.gc-sec[data-gc="cms"]').last().screenshot({ path: path.join(SHOT, 'card-cms.png') }).catch((e) => console.log('screenshot: ' + e.message.split('\n')[0])); }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  console.log('📂 Day 1\'s activities wait for the Backup Drive (🔗 Link Backup with its line on top; the set-up and Day 2 open; linked, the activity opens; never a trainer or a site with the Drive off); 🏅 Scores shows 📂 Drive link and the CMS read\'s 🗂 CMS file %.');
})().catch(e => { console.error(e); process.exit(1); });
