// @check browser — 🔗 Link Backup on every Your Task, beside 🗂 LSH CaseWorX and 📁 Case Backup Files: it opens the linking steps (the folder, Share as Editor, copy the link, paste it, build, check) and the firm's case folder structure from the Worker
// js/cm-backup-link.js wraps CMSbTask.launch (js/cm-tool-split.js). On Day 1's the Case Plan in the 🧪 Practice Lab, as a trainee:
// the pair holds three buttons, 🔗 Link Backup last, bold and at least 16px; it opens a dialog with the seven steps (the root folder
// named, Share, Editor, the folder's link, 🔗 Link my folder, ✓ Check my drive), a paste box for a trainee who has not linked, and
// every folder of the firm's standard (the Worker's "standard", in order, nested); a link that is not Google Drive is refused in
// the dialog; Escape and ✕ close it; it fits 1366×768 without the page scrolling sideways.
// Usage: node .github/scripts/backup-link.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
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
  if (!pair) fail('no LSH CaseWorX | Case Backup Files pair on the Your Task');
  else {
    if (pair.length !== 3) fail(`the pair has ${pair.length} buttons, not three: ${JSON.stringify(pair.map(b => b.t))}`);
    const l = pair[pair.length - 1];
    if (!l || !/Link Backup/.test(l.t) || !/cfx-launch-link/.test(l.cls)) fail(`🔗 Link Backup is not the pair's last button: ${JSON.stringify(pair.map(b => b.t))}`);
    else { if (!l.vis) fail('🔗 Link Backup is not visible'); if (l.px < 16 || l.w < 700) fail(`🔗 Link Backup is ${l.px}px weight ${l.w}, not bold 16px`); }
    if (!/LSH CaseWorX/.test(pair[0].t) || !/Case Backup Files/.test((pair[1] || {}).t || '')) fail(`the pair lost a tool: ${JSON.stringify(pair.map(b => b.t))}`);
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
    return { steps, tree, std, paste: !!h.querySelector('[data-bkl-link]'), off: !!h.querySelector('.bkl-off'), card: { top: card.top, bottom: card.bottom, left: card.left, right: card.right }, sideways: document.documentElement.scrollWidth - innerWidth };
  });
  if (!d) fail('🔗 Link Backup opened nothing');
  else {
    const root = d.std.root || 'LSH Case Backups', all = d.steps.join(' | ');
    if (d.steps.length !== 7) fail(`the dialog has ${d.steps.length} steps, not seven`);
    for (const w of [root, 'New folder', 'Share', 'Editor', 'drive.google.com/drive/folders', 'Link my folder', 'Check my drive']) if (!all.includes(w)) fail(`the steps never say "${w}": ${all}`);
    const want = (d.std.standard || []).map(p => p.split('/').pop());
    if (!want.length) fail('the Worker gave no standard');
    if (JSON.stringify(d.tree.map(t => t.name)) !== JSON.stringify(want)) fail(`the structure is not the firm's standard, in order: ${JSON.stringify(d.tree.map(t => t.name))}`);
    (d.std.standard || []).forEach((p, i) => { const t = d.tree[i]; if (t && i && p.split('/').length > d.std.standard[i - 1].split('/').length && !(t.pad > d.tree[i - 1].pad)) fail(`${p} is not nested under its parent`); });
    // the paste box is for a site where the Backup Drive is switched on; where it is off, the dialog says so instead
    if (d.std.configured && !d.paste) fail('a trainee who has not linked gets no paste box in the dialog');
    if (!d.std.configured && (d.paste || !d.off)) fail(`the Backup Drive is off here: want no paste box and the "isn't switched on" line, got paste ${d.paste}, line ${d.off}`);
    d.configured = !!d.std.configured;
    if (d.card.top < 0 || d.card.bottom > 768 + 1 || d.card.left < 0 || d.card.right > 1366 + 1) fail(`the dialog does not fit 1366×768: ${JSON.stringify(d.card)}`);
    if (d.sideways > 1) fail(`the page scrolls sideways by ${d.sideways}px`);
  }

  // a link that is not Google Drive is refused in the dialog, which stays open (where linking is switched on)
  if (d && d.configured) {
  await page.fill('#cmBackupLink .bkl-paste input', 'https://example.com/folder');
  await page.click('#cmBackupLink [data-bkl-link]');
  const refused = await page.evaluate(() => { const m = document.querySelector('#cmBackupLink [data-bkl-msg]'); return m ? m.textContent : null; });
  if (!refused || !/drive\.google\.com/.test(refused)) fail(`a link that is not Google Drive was not refused: ${refused}`);
  }

  await page.keyboard.press('Escape');
  if (await page.$('#cmBackupLink')) fail('Escape did not close the dialog');
  await page.click('.ctl-page .cfx-launch-link');
  await page.click('#cmBackupLink .bkl-x');
  if (await page.$('#cmBackupLink')) fail('✕ did not close the dialog');

  await browser.close();
  if (failures.length) { console.error('✗ backup-link\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log('✓ backup-link: 🔗 Link Backup on the Your Task, its seven steps and the firm\'s structure');
})().catch(e => { console.error('✗ backup-link: ' + e.message); process.exit(1); });
