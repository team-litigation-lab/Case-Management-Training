// @check browser — ✔ Step checks on every practical activity: on Days 1, 2, 3 and 5 the panel opens from the activity's Practice Lab page with one step per Your Task step, a wrong state gets ✗ and what's missing, a right one ✓ (a draft, the Net Sheet, figures, a call, a self-check), type ≥ 16px bold, the panel fits, and using it changes nothing the trainee is scored on and sends nothing but the read-only CMS read
// js/cm-step-checks-tasks.js on js/cm-step-checks.js. As a trainee at 1366x768:
//   · every practical activity is registered, and the Practice Lab page of d1m3-a1 (Day 1), d2m4-a2 (Day 2), d3m4-a1
//     (Day 3, the Net Sheet), d2m3-a1 (a call) and d5m4-a2 (Day 5) carries ✔ Step checks beside 💡 Tips, the page still fits;
//   · the panel has one numbered step per Your Task step, fits the window (scrolls inside), its type 16px or more and bold;
//   · d1m3-a1: an email to the adjuster that talks about his injuries and leaves out the Recorded Statement ✗, a right one ✓;
//     d2m4-a2: tasks with a line missing its date and a proposed demand figure ✗, owners and dates on every line ✓;
//     d3m4-a1: no Net Sheet check ✗; a sheet whose fee doesn't tie out ✗ naming Attorney Fees; one that ties out ✓; a
//     wrong Stream 1 share ✗ (the answer not given), the right shares ✓; a self-check unticked ✗, ticked ✓, and
//     📤 Submit's task states follow (cmStepChecks.taskStates); the CaseWorX step gives a plain reason (no CMS here);
//     d2m3-a1: no call ✗ naming who to call; the call taken ✓; d5m4-a2: a Skip-Trace note without the criteria ✗, with them ✓;
//   · around every use of the panel, the trainee's progress, practice progress, submissions, lab actions, the Case Flow
//     record (scores included) and localStorage are exactly as they were, and the only request sent is the read-only
//     /api/cms-file {"action":"mine"} (and the page's own storage reads).
// Usage: node .github/scripts/step-checks-tasks.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const failures = []; const fail = (m) => failures.push(m);
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Step', 'Checker' + 'abcdefghij'.split('').sort(() => Math.random() - 0.5).slice(0, 4).join(''), 'B100926');   // (a new trainee each run)
  await page.evaluate(() => { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); });

  const reg = await page.evaluate(() => { const ids = cmStepChecks.ids(), out = [];
    (CM_CASE_FLOW.sequence || []).forEach(d => d.phases.forEach(p => p.blocks.forEach(id => { const b = CM_CASE_FLOW.days.flatMap(x => x.modules).flatMap(m => m.blocks).find(x => x.id === id);
      if (b && b.kind === 'activity' && !ids.includes(id)) out.push(id); })));
    return { n: ids.length, missing: out }; });
  if (reg.missing.length) fail(`practical activities without step checks: ${reg.missing.join(', ')}`);

  const open = async (id) => {
    const at = await page.evaluate(async (id) => { const sleep = ms => new Promise(r => setTimeout(r, ms)); if (window.cmStepChecks) cmStepChecks.close();
      for (const d of DAYS.filter(x => x.cf)) { const li = d.lessons.findIndex(l => l.cf && l.cf.block && l.cf.block.id === id); if (li >= 0) { cmTaskLab.open(d.id, li); await sleep(500); return d.cf.n; } } return 0; }, id);
    const band = await page.evaluate(() => { const b = document.querySelector('.cm-sc-open'), t = document.querySelector('.cfx-ref-open');
      return { btn: !!b, beside: !!(b && t && b.nextElementSibling === t), px: b ? parseFloat(getComputedStyle(b).fontSize) : 0, w: b ? parseInt(getComputedStyle(b).fontWeight, 10) : 0 }; });
    if (!band.btn || !band.beside) fail(`${id} (Day ${at}): its Practice Lab page should carry ✔ Step checks beside 💡 Tips: ${JSON.stringify(band)}`);
    if (band.px < 16 || band.w < 700) fail(`${id}: the button's type should be 16px bold: ${JSON.stringify(band)}`);
    if (!band.btn) return null;
    await page.click('.cm-sc-open'); await page.waitForTimeout(250);
    const pop = await page.evaluate((id) => { const p = document.querySelector('.cm-sc-pop'); if (!p) return null; const r = p.getBoundingClientRect(), small = [];
      for (const el of p.querySelectorAll('*')) { if (![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || !el.getClientRects().length) continue;
        const cs = getComputedStyle(el); if (parseFloat(cs.fontSize) < 15.95 || parseInt(cs.fontWeight, 10) < 600) small.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}" ${cs.fontSize} ${cs.fontWeight}`); }
      return { steps: p.querySelectorAll('.cm-sc-step').length, want: (CM_CF_SLIDES[id].steps || []).length, checks: p.querySelectorAll('[data-sc-go]').length,
        fits: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, small: small.slice(0, 3), navy: getComputedStyle(p).color }; }, id);
    if (!pop) { fail(`${id}: the panel did not open`); return null; }
    if (pop.steps !== pop.want || pop.checks < pop.want) fail(`${id}: one step and one check per Your Task step: ${JSON.stringify(pop)}`);
    if (!pop.fits) fail(`${id}: the panel should fit the window`);
    if (pop.small.length) fail(`${id}: the panel's type should be 16px or more and bold: ${pop.small.join('; ')}`);
    if (pop.navy !== 'rgb(30, 35, 64)') fail(`${id}: the panel's type should be navy #1E2340: ${pop.navy}`);
    return pop;
  };
  const res = (k) => page.evaluate((k) => { const el = document.querySelector(`.cm-sc-pop [data-sc-res="${k}"]`); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; }, k);
  const press = async (k) => { await page.click(`.cm-sc-pop [data-sc-go="${k}"]`); await page.waitForTimeout(200); return res(k); };
  const fill = (sel, v) => page.fill(`.cm-sc-pop ${sel}`, v);
  const snap = () => page.evaluate(() => JSON.stringify({ p: state.progress, pp: state.practiceProgress, s: state.submissions, lab: state.completedLabActions,
    cf: (window.cmCaseFlow && typeof cmCaseFlow.record === 'function') ? cmCaseFlow.record() : null, df: state.docFiling || null, notes: state.notes,
    mem: Object.keys(mem).sort().map(k => [k, JSON.stringify(mem[k])]), ls: Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]) }));
  const sent = []; const onReq = r => { if (r.method() !== 'GET') sent.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() || ''}`.slice(0, 160)); };
  let before = null;
  // (the page's own save of what came before, a navigation or a record the test set up, goes out first: it is not the panel's)
  const watch = async () => { await page.evaluate(async () => { if (typeof cloudSaveNow === 'function') await cloudSaveNow(); }); await page.waitForTimeout(300); before = await snap(); page.on('request', onReq); };
  const unwatch = async (what) => { page.off('request', onReq); const after = await snap();
    if (after !== before) fail(`${what}: using the step checks changed what the trainee is scored on:\n    before ${before.slice(0, 260)}\n    after  ${after.slice(0, 260)}`); };
  await page.waitForTimeout(5000);   // (the page's own save of sign-in has gone out)

  // ---- Day 1: d1m3-a1, the email to the adjuster (a draft) and a self-check ----
  if (await open('d1m3-a1')) {
    await watch();
    await fill('[data-stc="t0p0a1"]', 'Dear Ms. Whitfield, this firm represents John Doe. Please direct all contact through the firm. He hurt his neck badly and is in treatment at urgent care now.');
    let t = await press('t0');
    if (!/Not yet/.test(t) || !/Take out: anything about his injuries/.test(t) || !/Recorded Statement/.test(t)) fail(`d1m3-a1 step 1: a wrong email should be told what to take out and add: "${t}"`);
    await fill('[data-stc="t0p0a1"]', 'Dear Ms. Whitfield, this firm represents John Doe in his claim from the collision. Please direct all contact, including any request for a Recorded Statement, through the firm and do not contact him directly.');
    t = await press('t0'); if (!/This step is right/.test(t)) fail(`d1m3-a1 step 1: a right email should pass: "${t}"`);
    await unwatch('d1m3-a1');
  }
  // ---- Day 2: d2m4-a2, one task per decision (a list) ----
  if (await open('d2m4-a2')) {
    await watch();
    await fill('[data-stc="t2p0"]', 'Serve the time-limited BI demand: owner CM, by 07/20/2026\nGap documentation leads the package\nUM consent requests on tender: owner CM, 08/12/2026\nI propose we ask $15,000 if Keystone refuses');
    let t = await press('t2');
    if (!/Line 2: a date/.test(t) || !/demand figure you propose/.test(t)) fail(`d2m4-a2 step 3: a task without a date and a proposed figure should be named: "${t}"`);
    await fill('[data-stc="t2p0"]', 'Serve the time-limited BI demand: owner CM, by 07/20/2026\nGap documentation leads the package: owner Atty. Thorne, 07/15/2026\nUM consent requests on tender: owner CM, 08/12/2026');
    t = await press('t2'); if (!/This step is right/.test(t)) fail(`d2m4-a2 step 3: tasks with owners and dates should pass: "${t}"`);
    await unwatch('d2m4-a2');
  }
  // ---- Day 3: d3m4-a1, the final Net Sheet ----
  if (await open('d3m4-a1')) {
    await watch();
    let t = await press('t1');
    if (!/Not yet/.test(t) || !/Check my sheet/.test(t)) fail(`d3m4-a1 step 2: with no Net Sheet checked it should say to check the sheet: "${t}"`);
    t = await press('t0'); await page.waitForTimeout(1200); t = await res('t0');
    if (!/Not yet/.test(t) || !/CaseWorX/.test(t) || t.length < 50) fail(`d3m4-a1 step 1: the CaseWorX check should give a plain reason when there is no read: "${t}"`);
    await page.click('.cm-sc-pop [data-sc-go="t4"]'); await page.waitForTimeout(150);
    if (!/Self-check/.test(await res('t4')) || /This step is right/.test(await res('t4'))) fail(`d3m4-a1 step 5: an unticked self-check should not pass: "${await res('t4')}"`);
    await page.check('.cm-sc-pop [data-stc="t4p0"]'); t = await press('t4');
    if (!/This step is right/.test(t) || !/on your word/.test(t)) fail(`d3m4-a1 step 5: a ticked self-check should pass, marked as the trainee's word: "${t}"`);
    const ts = await page.evaluate(() => cmStepChecks.taskStates('d3m4-a1', CM_CF_SLIDES['d3m4-a1'].steps));
    if (ts[1] !== false || ts[4] !== true || ts[2] !== undefined) fail(`📤 Submit's task states should follow the checks (step 2 ✗, step 5 ✓, step 3 unchecked): ${JSON.stringify(ts)}`);
    await unwatch('d3m4-a1 (no sheet)');
    // the trainee's Net Sheet, checked by the Net Sheet itself: the fee wrong, then every line tied out (set as the sheet would keep it)
    const sheet = (feeOk) => page.evaluate((feeOk) => { const at = new Date().toISOString(), cells = ['L7', 'L11', 'L20', 'L26', 'L30', 'L44', 'D61', 'I61', 'L52'];
      const got = {L7: 40000, L11: feeOk ? 13333.33 : 13332, L20: 486.75, L26: 4580, L30: 1240, L44: 5820, D61: 312.4, I61: 0, L52: feeOk ? 20359.92 : 20361.25};
      const items = cells.map(c => ({cell: c, ok: feeOk || !['L11', 'L52'].includes(c), got: got[c]}));
      mem['net-sheet'] = {v: 2, files: {A: {cells: {}, updatedAt: at, checks: {final: {passed: items.filter(x => x.ok).length, total: items.length, at, items}}}}}; }, feeOk);
    await sheet(false); await watch();
    t = await press('t1');
    if (!/Attorney Fees doesn't tie out/.test(t) || /Gross Settlement doesn't/.test(t)) fail(`d3m4-a1 step 2: a sheet whose fee doesn't tie out should name Attorney Fees only: "${t}"`);
    await fill('[data-stc="t2p1-0"]', '121.68'); await fill('[data-stc="t2p1-1"]', '$310.00'); await fill('[data-stc="t2p1-2"]', '1,145.00');
    t = await press('t2');
    if (!/Stream 1's share of the receipted costs: not what the file gives/.test(t) || /Peach State's reduced lien: not/.test(t)) fail(`d3m4-a1 step 3: a wrong share should be named, the right ones not: "${t}"`);
    if (/121\.69/.test(t)) fail(`d3m4-a1 step 3: the feedback should not give the answer: "${t}"`);
    await unwatch('d3m4-a1 (the fee wrong)');
    await sheet(true); await watch();
    t = await press('t1'); if (!/This step is right/.test(t)) fail(`d3m4-a1 step 2: a sheet that ties out should pass: "${t}"`);
    await fill('[data-stc="t2p1-0"]', '$121.69'); t = await press('t2'); if (!/This step is right/.test(t)) fail(`d3m4-a1 step 3: the sheet and the right shares should pass: "${t}"`);
    t = await press('t3'); if (/This step is right/.test(t) || !/Self-check/.test(t)) fail(`d3m4-a1 step 4: the net ties out but its self-check part isn't ticked: "${t}"`);
    await unwatch('d3m4-a1 (tied out)');
  }
  // ---- a call: d2m3-a1 ----
  if (await open('d2m3-a1')) {
    await page.evaluate(() => { const R = cmCaseFlow.record(); if (R.calls) delete R.calls['d2m3-a1']; });
    await watch();
    let t = await press('t0'); if (!/Not yet/.test(t) || !/Take the call with John Doe/.test(t)) fail(`d2m3-a1 step 1: no call should say to take the call with John Doe: "${t}"`);
    await unwatch('d2m3-a1 (no call)');
    await page.evaluate(() => { const R = cmCaseFlow.record(); R.calls = R.calls || {}; R.calls['d2m3-a1'] = {at: new Date().toISOString(), lines: 12}; });
    await watch();
    t = await press('t0'); if (!/This step is right/.test(t) || !/Call taken/.test(t)) fail(`d2m3-a1 step 1: the call taken should pass: "${t}"`);
    await unwatch('d2m3-a1 (the call taken)');
  }
  // ---- Day 5: d5m4-a2, why no Skip-Trace on John Doe ----
  if (await open('d5m4-a2')) {
    await watch();
    await fill('[data-stc="t1p0"]', 'We should run a skip trace on John now. He has not answered our calls for weeks and we cannot find him anywhere at all, so the investigator should start today.');
    let t = await press('t1'); if (!/Not yet/.test(t) || !/certified mail and email/.test(t) || !/not justified yet/.test(t)) fail(`d5m4-a2 step 2: a note without the criteria should say what's missing: "${t}"`);
    await fill('[data-stc="t1p0"]', 'A Skip-Trace on John Doe is not justified yet. Day 1 criteria: the channel ladder ran (two calls, email, text, then Margaret Doe); the letter went by certified mail and email; but the response deadline had not expired: Margaret reached him on the response date.');
    t = await press('t1'); if (!/This step is right/.test(t)) fail(`d5m4-a2 step 2: a note testing the three criteria should pass: "${t}"`);
    await unwatch('d5m4-a2');
  }
  // closes with Esc
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  if (await page.$('.cm-sc-pop')) fail('Esc should close the panel');
  const other = sent.filter(x => !/\/api\/cms-file \{"action":"mine"\}$/.test(x) && !/\/api\/storage\/get/.test(x));
  if (other.length) fail(`the step checks sent something besides the read-only CMS read: ${other.join(' | ')}`);
  if (!sent.some(x => /\/api\/cms-file/.test(x))) fail('the CaseWorX check sent no read');

  await browser.close();
  if (failures.length) { console.error(failures.map(f => '✗ ' + f).join('\n')); process.exit(1); }
  console.log(`✓ ${reg.n} panels registered; Days 1, 2, 3 and 5: wrong → ✗ with what's missing, right → ✓; the panel fits, 16px bold; nothing the trainee is scored on changed, and only the read-only CMS read was sent`);
})();
