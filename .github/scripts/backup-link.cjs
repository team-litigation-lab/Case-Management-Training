// @check browser — 🔗 Link Backup on every Your Task beside 🗂 LSH CaseWorX (📁 Case Backup Files is in its card): full screen, the linking steps, the firm's case folder structure from the Worker, and 📤 Submit for grading on four measures (accuracy, attention to detail, following instructions, compliance) that the 🏅 Scorecard's 📂 Backup Drive shows
// js/cm-backup-link.js wraps CMSbTask.launch (js/cm-tool-split.js). On Day 1's the Case Plan in the 🧪 Practice Lab, as a trainee:
// the pair holds two buttons, 🗂 LSH CaseWorX and 🔗 Link Backup, bold and at least 16px; 🔗 Link Backup opens a dialog over the
// whole screen with the seven steps (the root folder named, Share, Editor, the folder's link, 🔗 Link my folder, 📤 Submit for
// grading), a paste box for a trainee who has not linked where linking is on, every folder of the firm's standard (the Worker's
// "standard", in order, nested), 📂 Open my Backup Drive ↗ and 📤 Submit for grading. measure() scores a drive on the four
// measures (a perfect drive 100; a missing, a misspelled and a misplaced folder and a misnamed file each lower their own
// measure; a folder missing also counts against Attention to detail and Following instructions, so a drive with 2 of the
// 16 folders fails; no file yet leaves Compliance out); a submit reads the drive (the Worker's "grade"), shows the score and each
// measure, saves "backup-link-grade" on the trainee's progress, and the 🏅 Scorecard lists it under 📂 Backup Drive.
// Escape and ✕ close it; nothing scrolls sideways at 1366×768.
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const last = 'Bkl' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Dana', last, 'B100926');

  const opened = await page.evaluate(() => { state.isAdmin = false; return cmTaskLab.openView('d1m4-a2', 'task'); });
  if (!opened) fail('the Case Plan\'s Your Task did not open in the 🧪 Practice Lab');
  await page.waitForTimeout(600);

  const pair = await page.evaluate(() => {
    const p = document.querySelector('.ctl-page .cfx-launch-pair');
    if (!p) return null;
    return [...p.querySelectorAll('button')].map(b => { const s = getComputedStyle(b); return { t: b.textContent.trim(), cls: b.className, px: parseFloat(s.fontSize), w: Number(s.fontWeight), vis: b.getClientRects().length > 0 }; });
  });
  if (!pair) fail('no LSH CaseWorX | Link Backup pair on the Your Task');
  else {
    if (pair.length !== 2) fail(`the pair has ${pair.length} buttons, not two (🗂 LSH CaseWorX, 🔗 Link Backup): ${JSON.stringify(pair.map(b => b.t))}`);
    const l = pair[pair.length - 1];
    if (!l || !/Link Backup/.test(l.t) || !/cfx-launch-link/.test(l.cls)) fail(`🔗 Link Backup is not the pair's last button: ${JSON.stringify(pair.map(b => b.t))}`);
    else { if (!l.vis) fail('🔗 Link Backup is not visible'); if (l.px < 16 || l.w < 700) fail(`🔗 Link Backup is ${l.px}px weight ${l.w}, not bold 16px`); }
    if (!/LSH CaseWorX/.test(pair[0].t)) fail(`the pair lost 🗂 LSH CaseWorX: ${JSON.stringify(pair.map(b => b.t))}`);
    if (pair.some(b => /Case Backup Files/.test(b.t))) fail('📁 Case Backup Files is still on the bar (it opens from 🔗 Link Backup\'s card)');
  }

  await page.click('.ctl-page .cfx-launch-link');
  await page.waitForFunction(() => document.querySelector('#cmBackupLink [data-bkl-tree]'), null, { timeout: 8000 }).catch(() => fail('the firm\'s structure never loaded in the dialog'));
  const d = await page.evaluate(async () => {
    const h = document.getElementById('cmBackupLink'); if (!h) return null;
    const steps = [...h.querySelectorAll('[data-bkl-steps] li')].map(li => li.textContent.replace(/\s+/g, ' ').trim());
    const tree = [...h.querySelectorAll('[data-bkl-tree] li')].map(li => ({ name: li.querySelector('b').textContent, pad: parseFloat(li.style.paddingLeft) }));
    const r = await fetch('/api/drive', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, authHeaders()), body: JSON.stringify({ action: 'standard' }) });
    const std = (await r.json()).standard;
    const card = h.querySelector('.bkl-card').getBoundingClientRect();
    return { steps, tree, std, paste: !!h.querySelector('[data-bkl-link]'), pasteInFoot: !!h.querySelector('.bkl-foot .bkl-paste [data-bkl-link]'), drive: !!h.querySelector('.bkl-drive'), submit: !!h.querySelector('[data-bkl-submit]'), ms: h.querySelectorAll('[data-bkl-m]').length, off: !!h.querySelector('.bkl-off'), card: { top: card.top, bottom: card.bottom, left: card.left, right: card.right }, sideways: document.documentElement.scrollWidth - innerWidth };
  });
  if (!d) fail('🔗 Link Backup opened nothing');
  else {
    const root = d.std.root || 'LSH Case Backups', all = d.steps.join(' | ');
    if (d.steps.length !== 7) fail(`the dialog has ${d.steps.length} steps, not seven`);
    for (const w of [root, 'New folder', 'Share', 'Editor', 'drive.google.com/drive/folders', 'Link my folder', 'Submit for grading']) if (!all.includes(w)) fail(`the steps never say "${w}": ${all}`);
    const want = (d.std.standard || []).map(p => p.split('/').pop());
    if (!want.length) fail('the Worker gave no standard');
    if (JSON.stringify(d.tree.map(t => t.name)) !== JSON.stringify(want)) fail(`the structure is not the firm's standard, in order: ${JSON.stringify(d.tree.map(t => t.name))}`);
    (d.std.standard || []).forEach((p, i) => { const t = d.tree[i]; if (t && i && p.split('/').length > d.std.standard[i - 1].split('/').length && !(t.pad > d.tree[i - 1].pad)) fail(`${p} is not nested under its parent`); });
    // the paste box is for a site where the Backup Drive is switched on; where it is off, the dialog says so instead
    if (d.std.configured && !d.paste) fail('a trainee who has not linked gets no paste box in the dialog');
    if (!d.std.configured && (d.paste || !d.off)) fail(`the Backup Drive is off here: want no paste box and the "isn't switched on" line, got paste ${d.paste}, line ${d.off}`);
    d.configured = !!d.std.configured;
    if (d.card.top < 0 || d.card.bottom > 768 + 1 || d.card.left < 0 || d.card.right > 1366 + 1) fail(`the dialog does not fit 1366×768: ${JSON.stringify(d.card)}`);
    if (d.card.right - d.card.left < 1366 * 0.95 || d.card.bottom - d.card.top < 768 * 0.95) fail(`the dialog does not use the whole screen: ${JSON.stringify(d.card)}`);
    // the paste box takes 📂 Open my Backup Drive ↗'s place in the foot bar until the folder is linked; one of them is always there
    if (!d.drive && !d.paste) fail('no 📂 Open my Backup Drive ↗, and no paste box in its place, in the dialog');
    if (d.paste && !d.pasteInFoot) fail('the paste box is not in the foot bar, where 📂 Open my Backup Drive ↗ was');
    if (d.paste && d.drive) fail('the paste box and 📂 Open my Backup Drive ↗ are both shown: the box takes the button\'s place until the folder is linked');
    if (!d.submit) fail('no 📤 Submit for grading in the dialog');
    if (d.ms !== 4) fail(`the dialog shows ${d.ms} measures, not four`);
    if (d.sideways > 1) fail(`the page scrolls sideways by ${d.sideways}px`);
  }

  // a link that is not Google Drive is refused in the dialog, which stays open (where linking is switched on)
  if (d && d.configured) {
  await page.fill('#cmBackupLink .bkl-paste input', 'https://example.com/folder');
  await page.click('#cmBackupLink [data-bkl-link]');
  const refused = await page.evaluate(() => { const m = document.querySelector('#cmBackupLink [data-bkl-msg]'); return m ? m.textContent : null; });
  if (!refused || !/drive\.google\.com/.test(refused)) fail(`a link that is not Google Drive was not refused: ${refused}`);
  }

  // measure(): the four measures, from drive statuses as the Worker gives them
  const m = await page.evaluate(() => {
    const std = ['01 Clients', '01 Clients/Doe-John', '01 Clients/Doe-John/01 Intake & Retainer', '02 Firm Administration'];
    const base = { standard: std, root: 'LSH Case Backups', folderName: 'LSH Case Backups', connected: true };
    const at = (x) => { const r = CMBackupLink.measure(x); return { score: r.score, ok: r.ok, ...Object.fromEntries(Object.entries(r.measures).map(([k, v]) => [k, v.pct])) }; };
    return {
      perfect: at({ ...base, built: true, lastMissing: [], naming: { report: { checked: 4, wrongFiles: 0 } } }),
      nofiles: at({ ...base, built: true, lastMissing: [] }),
      flawed: at({ ...base, folderName: 'lsh backups', found: { missing: ['02 Firm Administration'], names: { '01 Clients/Doe-John': 'John Doe' }, misplaced: { '01 Clients/Doe-John': 'the top folder' } },
        setup: { filing: [{ ok: true, nameOk: false, name: 'intake.pdf', title: 'Intake', folder: '01 Intake & Retainer', home: '01 Intake & Retainer' }] }, naming: { report: { checked: 2, wrongFiles: 1 } } }),
      // 2 of the firm's 16 folders, both right, no file yet: the folders missing count against every measure, so it can't pass
      sparse: (() => { const big = Array.from({ length: 16 }, (x, i) => `${String(i + 1).padStart(2, '0')} Folder`); return at({ ...base, standard: big, built: true, lastMissing: big.slice(2) }); })()
    };
  });
  const p = m.perfect, f = m.flawed;
  if (p.score !== 100 || !p.ok || [p.accuracy, p.detail, p.instructions, p.compliance].some(v => v !== 100)) fail(`a perfect drive is not 100 on every measure: ${JSON.stringify(p)}`);
  if (m.nofiles.compliance !== null || m.nofiles.score !== 100) fail(`with no file yet, Compliance should be left out (n/a): ${JSON.stringify(m.nofiles)}`);
  if (!(f.accuracy < 100 && f.detail < 100 && f.instructions < 100 && f.compliance < 100) || f.score >= p.score) fail(`a missing, a misspelled and a misplaced folder and a misnamed file should lower each measure: ${JSON.stringify(f)}`);
  if (m.sparse.ok || m.sparse.score >= 50 || m.sparse.detail >= 50 || m.sparse.instructions >= 50) fail(`a drive with 2 of the 16 folders should fail, its missing folders counting against Attention to detail and Following instructions too: ${JSON.stringify(m.sparse)}`);

  // 📤 Submit for grading: the Worker's "grade" (answered here as a linked, built drive), the score shown and saved
  const sub = await page.evaluate(async () => {
    const real = window.fetch, st = CMDrive.status;
    const drive = { configured: true, connected: true, built: true, standard: ['01 Clients', '01 Clients/Doe-John'], root: 'LSH Case Backups', folderName: 'LSH Case Backups', lastMissing: ['01 Clients/Doe-John'], naming: { report: { checked: 2, wrongFiles: 0 } } };
    CMDrive.status = () => drive;
    window.fetch = async (u, o) => (String(u).includes('/api/drive') && String(o && o.body).includes('"grade"')) ? new Response(JSON.stringify({ grades: {}, drive }), { status: 200 }) : real(u, o);
    try { CMBackupLink.close(); CMBackupLink.open(); await new Promise(r => setTimeout(r, 300)); document.querySelector('#cmBackupLink [data-bkl-submit]').click(); await new Promise(r => setTimeout(r, 1200)); }
    finally { window.fetch = real; CMDrive.status = st; }
    const sc = document.querySelector('#cmBackupLink [data-bkl-score]'), acc = document.querySelector('#cmBackupLink [data-bkl-m="accuracy"] .bkl-m-v');
    return { score: sc ? sc.textContent : null, acc: acc ? acc.textContent : null, saved: await storeGet('backup-link-grade') };
  });
  if (!sub.score || !/^\d+%/.test(sub.score)) fail(`📤 Submit for grading showed no score: ${JSON.stringify(sub)}`);
  if (sub.acc !== '50%') fail(`Accuracy for a drive missing one of two folders should read 50%: ${sub.acc}`);
  if (!sub.saved || typeof sub.saved.score !== 'number' || !sub.saved.measures || sub.saved.measures.accuracy !== 50 || sub.saved.attempts !== 1) fail(`the grade was not saved on the trainee's progress: ${JSON.stringify(sub.saved)}`);
  await page.evaluate(() => CMBackupLink.close());

  // the 🏅 Scorecard's 📂 Backup Drive lists it, with the four measures
  await page.evaluate(() => { if (typeof flushSave === 'function') flushSave(); location.hash = '#/scorecard'; });
  await page.waitForTimeout(1500);
  const card = await page.evaluate(() => { document.querySelectorAll('#app details').forEach(x => { x.open = true; }); const t = document.getElementById('app').textContent || ''; return { row: /Backup Drive submitted/.test(t), m: /Attention to detail/.test(t) && /Following instructions/.test(t) && /Compliance/.test(t) }; });
  if (!card.row || !card.m) fail(`the 🏅 Scorecard does not list the submitted Backup Drive with its four measures: ${JSON.stringify(card)}`);
  await page.evaluate(() => cmTaskLab.openView('d1m4-a2', 'task')); await page.waitForTimeout(600);

  await page.click('.ctl-page .cfx-launch-link'); await page.waitForTimeout(200);
  await page.keyboard.press('Escape');
  if (await page.$('#cmBackupLink')) fail('Escape did not close the dialog');
  await page.click('.ctl-page .cfx-launch-link');
  await page.click('#cmBackupLink .bkl-x');
  if (await page.$('#cmBackupLink')) fail('✕ did not close the dialog');

  await browser.close();
  if (failures.length) { console.error('✗ backup-link\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log('✓ backup-link: 🔗 Link Backup on the Your Task, full screen: its seven steps, the firm\'s structure, and 📤 Submit for grading on four measures, on the 🏅 Scorecard');
})().catch(e => { console.error('✗ backup-link: ' + e.message); process.exit(1); });
