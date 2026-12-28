// @check browser — 📤 Submit for grading grades the whole activity and an early Submit never caps it: Day 3's Net Sheet activity handed in after one task (the confirm lists the unfinished tasks) gets a low, partial grade that uses no attempt; finished and handed in again, the grade is the full work's, and a later lower attempt never lowers the best
// js/cm-submit-whole.js, js/cm-cms-submit.js, js/cm-ai-grader.js and js/cm-scorecard.js (skillActs), in a real browser, as a
// trainee on Day 3's main practical (d3m4-a1, Completing the Final Dual-Tab Net Sheet), with CaseWorX opened by its 🚀 Launch:
//   · the tool window's button says it submits the activity; pressing it asks first, says it grades the WHOLE activity,
//     lists the tasks not finished ("Submit anyway? … your best grade counts");
//   · one task ticked, Submit anyway: graded low, kept as a partial hand-in (no graded attempt used, no 🔑 I'm done);
//   · the rest done (every step ticked, the Net Sheet's final stage tied out, the source documents filed) and 📤 pressed
//     again: graded again (not the stored grade shown), and the grader saw the Net Sheet: the grade is the full work's;
//   · a third, lower grade: the best stays the grade, on the record and on the Scorecard.
// The AI is answered by the test (callAIJson): the test server has no AI key. It grades high only when the Net Sheet's
// tie-out is in what it was sent, as a grader reading the evidence would.
// Usage: node .github/scripts/submit-whole.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
const ID = 'd3m4-a1';

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  page.on('dialog', d => { fail(`a browser dialog opened: "${d.message()}"`); d.dismiss().catch(() => {}); });
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const last = 'Whole' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Mau', last, 'B100926');

  // the grader: a low grade unless the Net Sheet's final stage tied out is in what it was sent; then what the test sets
  await page.evaluate(() => {
    window.__sent = []; window.__full = { accuracyScore: 33, presenceScore: 28, riskScore: 19, efficiencyScore: 14 };
    window.callAIJson = async (...a) => { const t = JSON.stringify(a); window.__sent.push(t);
      const full = /Net Sheet[^"]*9 of 9 lines tie out/.test(t);
      return Object.assign(full ? Object.assign({}, window.__full) : { accuracyScore: 12, presenceScore: 10, riskScore: 12, efficiencyScore: 6 },
        { strengths: ['You started with the Lien Tracker.'], blindspots: ['The Net Sheet is not finished.'], growthSuggestions: ['Tie out both tabs.'] }); };
  });
  const stage = await page.evaluate((id) => window.cmCaseFlow.netStage ? cmCaseFlow.netStage(id) : '', ID);
  if (stage !== 'final') fail(`${ID} should be checked at the Net Sheet's final stage: "${stage}"`);

  // the Your Task in the 🧪 Practice Lab, and CaseWorX from its 🚀 Launch
  const open = () => page.evaluate((id) => { if (!cmTaskLab.openView(id, 'task')) return false; cmCaseFlow.tool('cms', id); return true; }, ID);
  if (!await open()) fail(`${ID}'s Your Task does not open in the 🧪 Practice Lab`);
  await page.waitForTimeout(700);
  const btn = await page.evaluate(() => { const b = document.querySelector('#cm-toolframe .cm-tf-submit'); return b ? { t: b.textContent, title: b.title } : null; });
  if (!btn) { fail('the CaseWorX window the activity opened has no 📤 Submit'); return done(); }
  if (!/Submit activity for grading/.test(btn.t) || !/whole activity/i.test(btn.title)) fail(`the 📤 button should say it submits the whole activity: ${JSON.stringify(btn)}`);

  // 1. one task done: the confirm, listing what is not finished
  await page.click('#cm-toolframe .cm-tf-submit'); await page.waitForTimeout(300);
  const dlg = await page.evaluate(() => { const d = document.querySelector('#cm-sw [role=dialog]'); return d ? { text: d.textContent, boxes: d.querySelectorAll('input[type=checkbox]').length } : null; });
  if (!dlg) { fail('📤 Submit for grading should ask first (no confirm opened)'); return done(); }
  if (!/whole activity/i.test(dlg.text) || !/not only the one you just did/.test(dlg.text)) fail(`the confirm should say it grades the whole activity: "${dlg.text.slice(0, 200)}"`);
  if (dlg.boxes !== 5) fail(`the confirm should list the activity's 5 tasks to tick: ${dlg.boxes}`);
  if (await page.evaluate((id) => (CMAIGrader.all().blocks[id] || {}).score !== undefined || window.__sent.length, ID)) fail('nothing should be graded before the confirm is answered');
  await page.check('#cm-sw input[data-k="0"]'); await page.waitForTimeout(150);
  const o1 = await page.evaluate(() => { const b = document.querySelector('#cm-sw .cm-sw-open'); return { text: b ? b.textContent : '', items: b ? [...b.querySelectorAll('li')].map(x => x.textContent) : [], go: (document.querySelector('#cm-sw .cm-sw-go') || {}).textContent }; });
  if (!/Submit anyway\?/.test(o1.text) || !/submit again after finishing, your best grade counts/.test(o1.text)) fail(`the confirm should ask "Submit anyway? You can submit again after finishing, your best grade counts": "${o1.text.slice(0, 300)}"`);
  if (o1.items.some(x => /^Task 1:/.test(x)) || !['Task 2:', 'Task 3:', 'Task 4:', 'Task 5:'].every(t => o1.items.some(x => x.startsWith(t)))) fail(`the unfinished tasks should be Tasks 2–5 (Task 1 ticked): ${JSON.stringify(o1.items)}`);
  if (!o1.items.some(x => /Net Sheet/.test(x))) fail(`the Net Sheet not tied out should be listed as unfinished: ${JSON.stringify(o1.items)}`);
  if (o1.go !== 'Submit anyway') fail(`with tasks open the button should read "Submit anyway": "${o1.go}"`);
  await page.click('#cm-sw .cm-sw-go');
  await page.waitForFunction((id) => { const r = CMAIGrader.all().blocks[id]; return r && typeof r.score === 'number'; }, ID, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  const g1 = await page.evaluate((id) => { const r = JSON.parse(JSON.stringify(CMAIGrader.all().blocks[id] || {})); const res = document.querySelector(`[data-aig-result="${id}"]`);
    return { r, shown: res ? (res.querySelector('.aig-score b') || {}).textContent : null, open: res ? !!res.querySelector('.aig-open') : false, doneBtn: res ? /I'm done/.test(res.textContent) : null }; }, ID);
  if (!(g1.r.score < 50)) fail(`the early hand-in should get a low grade: ${g1.r.score}`);
  if ((g1.r.tries || 0) !== 0 || g1.r.partials !== 1) fail(`a hand-in with tasks unfinished should use no graded attempt (tries ${g1.r.tries}, partials ${g1.r.partials})`);
  if (!Array.isArray(g1.r.open) || g1.r.open.length < 4) fail(`the grade should keep the tasks that were open: ${JSON.stringify(g1.r.open)}`);
  if (g1.shown !== String(g1.r.score)) fail(`the slide should show the grade: ${g1.shown}`);
  if (!g1.open) fail('the result should say it was graded with tasks unfinished');
  if (g1.doneBtn) fail('a partial hand-in should offer no 🔑 I\'m done (it is never final)');
  if (!/handed this in before finishing/.test(await page.evaluate(() => window.__sent[window.__sent.length - 1]))) fail('the grader should be told which tasks are not finished yet');

  // 2. the rest done: every step, the Net Sheet's final stage tied out, the source documents filed; 📤 again
  await page.evaluate(async (id) => {
    const at = new Date().toISOString();
    await storeSet('net-sheet', { files: { A: { cells: {}, checks: { final: { passed: 9, total: 9, at, items: [] } } } } });
    state.docFiling = state.docFiling || {}; ((window.CM_CF_DOC_PACKETS || {})[id] || []).forEach(d => { state.docFiling[d] = { filed: true, name: d, category: 'Others', attempts: 1, at }; });
  }, ID);
  await page.waitForTimeout(300);
  if (!await page.$('#cm-toolframe .cm-tf-submit')) await open(), await page.waitForTimeout(600);
  await page.click('#cm-toolframe .cm-tf-submit'); await page.waitForTimeout(300);
  const ticked = await page.evaluate(() => [...document.querySelectorAll('#cm-sw input[type=checkbox]')].map(x => x.checked));
  if (ticked[0] !== true) fail(`the task ticked before should stay ticked: ${JSON.stringify(ticked)}`);
  for (let k = 0; k < 5; k++) await page.check(`#cm-sw input[data-k="${k}"]`);
  await page.waitForTimeout(150);
  const o2 = await page.evaluate(() => ({ text: (document.querySelector('#cm-sw .cm-sw-open') || {}).textContent || '', go: (document.querySelector('#cm-sw .cm-sw-go') || {}).textContent }));
  if (/Not finished yet/.test(o2.text) || !/Submit for grading/.test(o2.go)) fail(`with every task done the confirm should list nothing open: ${JSON.stringify(o2)}`);
  const sentBefore = await page.evaluate(() => window.__sent.length);
  await page.click('#cm-sw .cm-sw-go');
  await page.waitForFunction(([id, n]) => window.__sent.length > n && !document.querySelector(`[data-aig="${id}"] .aig-go[disabled]`) && (CMAIGrader.all().blocks[id] || {}).tries >= 1, [ID, sentBefore], { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  const g2 = await page.evaluate((id) => { const r = JSON.parse(JSON.stringify(CMAIGrader.all().blocks[id] || {})); const res = document.querySelector(`[data-aig-result="${id}"]`);
    return { r, sent: window.__sent.length, shown: res ? (res.querySelector('.aig-score b') || {}).textContent : null, open: res ? !!res.querySelector('.aig-open') : null }; }, ID);
  if (g2.sent <= sentBefore) fail('📤 pressed again on a graded activity should grade it again (it only showed the stored grade)');
  if (g2.r.score !== 94) fail(`finished and handed in again, the grade should be the full work's (94), not capped by the early one: ${g2.r.score}`);
  if (g2.r.tries !== 1 || g2.r.open) fail(`the complete hand-in should be graded attempt 1 with nothing open: ${JSON.stringify({ tries: g2.r.tries, open: g2.r.open })}`);
  if (g2.shown !== '94' || g2.open) fail(`the slide should show 94 with no unfinished tasks: ${g2.shown}, open note ${g2.open}`);
  if (!/Net Sheet[^"]*9 of 9 lines tie out/.test(await page.evaluate(() => window.__sent[window.__sent.length - 1]))) fail('the grader should be sent the Net Sheet stage it is checked at');

  // 3. a later, lower attempt: the best stays the grade
  await page.evaluate(() => { window.__full = { accuracyScore: 20, presenceScore: 18, riskScore: 14, efficiencyScore: 8 }; });
  await page.click('#cm-toolframe .cm-tf-submit'); await page.waitForTimeout(300);
  await page.click('#cm-sw .cm-sw-go');
  await page.waitForFunction((id) => (CMAIGrader.all().blocks[id] || {}).tries >= 2, ID, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  const g3 = await page.evaluate((id) => { const r = JSON.parse(JSON.stringify(CMAIGrader.all().blocks[id] || {})); const res = document.querySelector(`[data-aig-result="${id}"]`);
    const sa = (window.cmScorecard && cmScorecard.skillActs ? cmScorecard.skillActs({ data: { 'cf-ai-grades': CMAIGrader.all(), 'work-log': state.workLog || [] } }) : []).filter(x => /Final Dual-Tab Net Sheet/.test(x.name));
    return { r, shown: res ? (res.querySelector('.aig-score b') || {}).textContent : null, lastNote: res ? (res.querySelector('.aig-lastnote') || {}).textContent : '', sa: sa.map(x => x.pct) }; }, ID);
  if (g3.r.score !== 94 || !g3.r.last || g3.r.last.score !== 60) fail(`a lower attempt (60) should be kept beside the best (94), never over it: ${JSON.stringify({ score: g3.r.score, last: g3.r.last && g3.r.last.score })}`);
  if (g3.shown !== '94' || !/Latest attempt: 60/.test(g3.lastNote || '')) fail(`the slide should show the best (94) and say the latest attempt was 60: ${g3.shown} / "${g3.lastNote}"`);
  if (g3.sa.length !== 1 || g3.sa[0] !== 94) fail(`the Scorecard's Skill Activities should count the best attempt once (94): ${JSON.stringify(g3.sa)}`);
  done();

  async function done(){
    await browser.close();
    if (failures.length) { console.error('✗ submit-whole:\n  - ' + failures.join('\n  - ')); process.exit(1); }
    console.log('✓ submit-whole: 📤 Submit grades the whole activity (the confirm lists the unfinished tasks), an early hand-in is partial and never final, the finished work is graded in full, and the best grade counts');
  }
})().catch(e => { console.error('✗ submit-whole:', e); process.exit(1); });
