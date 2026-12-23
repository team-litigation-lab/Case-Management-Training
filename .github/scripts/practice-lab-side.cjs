// @check browser — 🧪 The Practice Lab's list of the day's activities: an activity only opened is never ✓ (done means handed in, as the Case Flow counts it), and beside a tool at 1366×768 the list stacks above the work so nothing is squeezed
// js/cm-task-lab.js doneOf and its .ctl-grid, as a trainee at 1366×768:
//   1. Day 1's Notes & Action Plan (d1m3-a1): 🎧 Transcription Activity opened and closed with Escape, nothing played or
//      answered, leaves a listen record {plays: 0, answers: []}: the lab's side list and the deck's activity card show no ✓
//      for it; once its Listening Check is handed in (listen.at) the ✓ shows;
//   2. 🗂 LSH CaseWorX opens the split (the lab is half the screen): the activities stack above the work as a row of chips
//      (the list as wide as the page, not a 143px column), the work keeps the page's width, and 🎯 Why this activity's
//      three columns stack into one; without the split the list is its own column beside the work.
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Lab', 'Side' + String(Date.now()).slice(-6).replace(/\d/g, (d) => 'abcdefghij'[d]), 'B100926');
  await page.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); });

  // 1. opened is not done
  const ID = 'd1m3-a1';
  if (!(await page.evaluate((id) => cmTaskLab.openView(id, 'task'), ID))) fail(`${ID}'s Your Task did not open in the 🧪 Practice Lab`);
  await page.waitForTimeout(700);
  const clicked = await page.evaluate(() => { const b = [...document.querySelectorAll('.ctl-page button')].find((x) => /Transcription Activity/.test(x.textContent)); if (b) b.click(); return !!b; });
  if (!clicked) fail('no 🎧 Transcription Activity button on the Notes & Action Plan\'s Your Task');
  await page.waitForTimeout(800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  const marks = async (id) => { await page.evaluate((id) => cmTaskLab.openView(id, 'task'), id); await page.waitForTimeout(400); return page.evaluate((id) => {
    const R = cmCaseFlow.record() || {}, d = DAYS.find((x) => x.cf && x.cf.n === 1);
    const acts = cmTaskLab.acts(d), k = acts.findIndex(([j]) => ((d.lessons[j].cf || {}).block || {}).id === id);
    const side = [...document.querySelectorAll('.ctl-side li > button')][k];
    const sl = buildDaySlides(d).find((s) => s.lessonIndex === acts[k][0]);
    const h = document.createElement('div'); h.innerHTML = sl ? cmTaskLab.card(d, sl, 0) : '';
    const li = [...h.querySelectorAll('.ctl-card li')][k];
    return { listen: (R.listen || {})[id] || null, side: !!(side && side.classList.contains('done')), deck: !!(li && li.classList.contains('done')), k };
  }, id); };
  const m0 = await marks(ID);
  if (!m0.listen) fail('opening 🎧 Transcription Activity left no listen record (the check proves nothing)');
  if (m0.side || m0.deck) fail(`an activity only opened shows ✓: side list ${m0.side}, deck card ${m0.deck} (${JSON.stringify(m0.listen)})`);
  await page.evaluate((id) => { const R = cmCaseFlow.record(); R.listen[id].at = new Date().toISOString(); }, ID);
  const m1 = await marks(ID);
  if (!m1.side || !m1.deck) fail(`an activity handed in (its Listening Check's .at) should show ✓ on the side list and the deck card: ${JSON.stringify(m1)}`);

  // 2. beside a tool at 1366
  const lay = () => page.evaluate(() => {
    const g = document.querySelector('.ctl-grid'), s = document.querySelector('.ctl-side'), w = document.querySelector('.ctl-work'), r = document.querySelector('.ctl-page .cfx-rat-g');
    const W = (e) => e ? Math.round(e.getBoundingClientRect().width) : 0;
    return { grid: W(g), side: W(s), work: W(w), sideTop: s ? Math.round(s.getBoundingClientRect().top) : 0, workTop: w ? Math.round(w.getBoundingClientRect().top) : 0,
      rat: r ? getComputedStyle(r).gridTemplateColumns.split(' ').length : 0, split: document.body.classList.contains('cm-tf-split') && document.body.classList.contains('cm-tf-open') };
  });
  await page.evaluate(() => cmTaskLab.openView('d1m1-open', 'task')); await page.waitForTimeout(700);
  const full = await lay();
  if (full.split) fail('the split is open before 🗂 LSH CaseWorX was pressed');
  if (!(full.side >= 200 && full.side < full.grid / 2 && Math.abs(full.sideTop - full.workTop) < 40)) fail(`without the split, the activities should be a column beside the work: ${JSON.stringify(full)}`);
  await page.evaluate(() => { window.open = () => null; CMSbTask.cms('d1m1-open'); }); await page.waitForTimeout(1500);
  const sp = await lay();
  if (!sp.split) fail(`🗂 LSH CaseWorX did not open the split: ${JSON.stringify(sp)}`);
  else {
    if (sp.side < sp.grid - 4 || sp.sideTop >= sp.workTop) fail(`beside the CMS the activities should stack above the work, as wide as the page (not a squeezed column): ${JSON.stringify(sp)}`);
    if (sp.work < sp.grid - 4) fail(`beside the CMS the work should keep the page's width: ${JSON.stringify(sp)}`);
    if (sp.rat !== 1) fail(`beside the CMS 🎯 Why this activity's columns should stack into one: ${sp.rat} columns`);
    const broken = await page.evaluate(() => [...document.querySelectorAll('.ctl-side li > button')].filter((b) => b.getClientRects().length).map((b) => { const t = b.querySelector('.ctl-st');
      return t && t.getClientRects().length ? { t: t.textContent, w: t.scrollWidth, cw: t.clientWidth, h: t.getBoundingClientRect().height, lh: parseFloat(getComputedStyle(t).lineHeight) || 22 } : null; }).filter(Boolean).filter((x) => x.w > x.cw + 1 || x.h > x.lh * 2.5));
    if (broken.length) fail(`beside the CMS an activity's name is squeezed: ${JSON.stringify(broken)}`);
  }
  await browser.close();
  if (failures.length) { console.error('Practice Lab side list check FAILED:\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log(`Practice Lab side list check passed: opened is not ✓, handed in is; beside the CMS the activities stack (${sp.side}px of ${sp.grid}px) and the Why card is one column`);
})().catch((e) => { console.error(e); process.exit(1); });
