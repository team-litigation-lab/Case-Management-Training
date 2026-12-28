// @check browser — 🧭 The Conflict Check walkthrough on Day 1 (the lesson's slide and Open the Matter's page in the 🧪 Practice Lab): six steps, a check per step that says right or what's missing, type ≥ 16px bold, and checking every step changes nothing the day is scored on; the per-step checks are reusable (js/cm-step-checks.js: another activity registers its own steps)
// js/cm-conflict-check.js, on js/cm-step-checks.js. As a trainee at 1366x768:
//   · the d1m1-cc lesson's one slide (The Rules) and d1m1-open's page in the 🧪 Practice Lab carry "🧭 Conflict Check
//     walkthrough" beside 💡 Tips, and no other slide of the day does; the slide still fits its screen with it;
//   · it opens six numbered steps, each with how to do it in CaseWorX (Search cases, No files match, 📝 New Intake,
//     + Add Case Note, the ⚖ panel) and its own ✔ Check this step; the panel fits the window (it scrolls inside), its
//     type is 16px or more and bold; ✕ and Esc close it;
//   · each check answers on its own step: a wrong answer "✗ Not yet. What's missing:" with the missing items (the host
//     driver, a last name alone, a result misread, the note's date and who cleared it), a right one "✓ This step is right.";
//     ✔ Check in CaseWorX gives a plain reason where CaseWorX can't be read (the test server has no CMS);
//   · checking every step, right and wrong, leaves the trainee's progress, practice progress, submissions, the Case Flow
//     record and localStorage exactly as they were, and sends nothing but the read-only /api/cms-file "conflictSteps".
// Usage: node .github/scripts/conflict-check-walkthrough.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const failures = []; const fail = (m) => failures.push(m);
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Conflict', 'Walker', 'B100926');
  await page.evaluate(() => { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); });
  const go = (block) => page.evaluate((block) => {
    const d = DAYS.find(x => x.cf && x.cf.n === 1), slides = buildDaySlides(d);
    const i = slides.findIndex(s => s.type === 'topic' && d.lessons[s.lessonIndex].cf.block.id === block);
    goto('day', d.id); state.dayViewMode = 'slides'; state.lessonSlide = i; state.slidePage = 0; render(); return i;
  }, block);
  // which slides of Day 1 carry the button
  const carriers = await page.evaluate(async () => {
    const sleep = ms => new Promise(r => setTimeout(r, ms)), d = DAYS.find(x => x.cf && x.cf.n === 1), slides = buildDaySlides(d), out = [];
    goto('day', d.id); state.dayViewMode = 'slides';
    for (let i = 0; i < slides.length; i++) { state.lessonSlide = i; state.slidePage = 0; render(); await sleep(15);
      if (document.querySelector('#lessonSlideWrap .cm-sc-open')) out.push(slides[i].type === 'topic' ? d.lessons[slides[i].lessonIndex].cf.block.id : slides[i].type); }
    return out; });
  if (carriers.join(' ') !== 'd1m1-cc') fail(`on the deck, only the Conflict Check lesson's slide should carry the walkthrough button: ${carriers.join(', ') || 'none'}`);
  if ((await go('d1m1-cc')) < 0) fail('Day 1 has no d1m1-cc slide');
  await page.waitForTimeout(400);
  const fit = await page.evaluate(() => { const w = document.getElementById('lessonSlideWrap'), b = w && w.querySelector('.cm-sc-open'), t = w && w.querySelector('.cfx-ref-open');
    const z = [...(w ? w.querySelectorAll('[style*="zoom"]') : [])].find(x => Number(x.style.zoom) < 1);
    return { btn: !!b, beside: !!(b && t && b.nextElementSibling === t), scrolls: document.scrollingElement.scrollHeight > innerHeight + 1, zoom: z ? z.style.zoom : null,
      px: b ? parseFloat(getComputedStyle(b).fontSize) : 0, w: b ? parseInt(getComputedStyle(b).fontWeight, 10) : 0 }; });
  if (!fit.btn || !fit.beside) fail(`the lesson's slide should carry 🧭 Conflict Check walkthrough beside 💡 Tips: ${JSON.stringify(fit)}`);
  if (fit.scrolls || fit.zoom) fail(`the lesson's slide should still fit one screen at full size with the button: ${JSON.stringify(fit)}`);
  if (fit.px < 16 || fit.w < 700) fail(`the button's type should be 16px bold: ${JSON.stringify(fit)}`);

  // what the day is scored on, before
  const snap = () => page.evaluate(() => JSON.stringify({ p: state.progress, pp: state.practiceProgress, s: state.submissions, lab: state.completedLabActions,
    cf: (window.cmCaseFlow && typeof cmCaseFlow.record === 'function') ? cmCaseFlow.record() : null,
    ls: Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)]) }));
  await page.waitForTimeout(5000);   // (the page's own save of the navigation above has gone out)
  const before = await snap();
  const sent = []; const onReq = r => { if (r.method() !== 'GET') sent.push(`${r.method()} ${new URL(r.url()).pathname} ${r.postData() || ''}`.slice(0, 160)); };
  page.on('request', onReq);

  await page.click('#lessonSlideWrap .cm-sc-open'); await page.waitForTimeout(300);
  const pop = await page.evaluate(() => { const p = document.querySelector('.cm-sc-pop'); if (!p) return null; const r = p.getBoundingClientRect(), txt = p.textContent, small = [];
    for (const el of p.querySelectorAll('*')) { if (![...el.childNodes].some(x => x.nodeType === 3 && x.textContent.trim()) || !el.getClientRects().length) continue;
      const cs = getComputedStyle(el); if (parseFloat(cs.fontSize) < 15.95 || parseInt(cs.fontWeight, 10) < 600) small.push(`${el.tagName} "${el.textContent.trim().slice(0, 30)}" ${cs.fontSize} ${cs.fontWeight}`); }
    return { steps: p.querySelectorAll('.cm-sc-step').length, checks: p.querySelectorAll('[data-sc-go]').length, fits: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth,
      how: ['Search cases', 'No files match', '📝 New Intake', '+ Add Case Note', '⚖ Possible conflict of interest', 'both ways round', 'Atty. Thorne'].filter(w => !txt.includes(w)), small: small.slice(0, 3) }; });
  if (!pop) fail('the walkthrough did not open');
  else {
    if (pop.steps !== 6 || pop.checks < 6) fail(`the walkthrough should have six steps, each with its check: ${JSON.stringify(pop)}`);
    if (!pop.fits) fail('the walkthrough panel should fit the window (it scrolls inside)');
    if (pop.how.length) fail(`the walkthrough should say how in CaseWorX: missing ${pop.how.join(', ')}`);
    if (pop.small.length) fail(`the walkthrough's type should be 16px or more and bold: ${pop.small.join('; ')}`);
  }
  const res = (k) => page.evaluate((k) => { const el = document.querySelector(`.cm-sc-pop [data-sc-res="${k}"]`); return el ? el.innerText.replace(/\s+/g, ' ').trim() : ''; }, k);
  const press = async (k, where) => { await page.click(`.cm-sc-pop [data-sc-go="${k}"]${where ? `[data-sc-where="${where}"]` : ':not([data-sc-where])'}`); await page.waitForTimeout(150); };
  // step 1: wrong, then right
  await page.fill('.cm-sc-pop .cm-cc-names', 'John Doe\nSmith\nMargaret Doe'); await press('names');
  let t = await res('names');
  if (!/Not yet\. What's missing/.test(t) || !/host driver/.test(t) || !/“Smith” is one name/.test(t)) fail(`step 1 should say what's missing (the host driver, a last name alone): "${t}"`);
  if (/Robert Smith|Kevin Alvarez/.test(t)) fail(`step 1 should name the missing party's role, not give the name away: "${t}"`);
  await page.fill('.cm-sc-pop .cm-cc-names', 'John Doe\nRobert Smith\nKevin Alvarez\nMargaret Doe\nKeystone Mutual\nHarbor Point\nCardinal State Mutual'); await press('names');
  if (!/This step is right/.test(await res('names'))) fail(`step 1 right should pass: "${await res('names')}"`);
  // step 2
  await press('search'); t = await res('search');
  if (!/not searched yet/.test(t) || !/both ways round/.test(t)) fail(`step 2 with nothing done should list what's missing: "${t}"`);
  for (let i = 0; i < 4; i++) await page.selectOption(`.cm-sc-pop [data-cc-s="${i}"]`, 'nomatch');
  // a carrier row each: the firm acting for one is not clear; only the insurer on other files (or no files) is
  if ((await page.$$('.cm-sc-pop [data-cc-c]')).length !== 3) fail('step 2 should have a row for each of the three carriers');
  for (let i = 0; i < 3; i++) await page.selectOption(`.cm-sc-pop [data-cc-c="${i}"]`, i === 1 ? 'firm' : 'insurer');
  await press('search'); t = await res('search');
  if (!/host driver's carrier: read each file that came up again/.test(t)) fail(`step 2 should question a carrier the firm acts for: "${t}"`);
  await page.selectOption('.cm-sc-pop [data-cc-c="1"]', 'insurer'); await page.selectOption('.cm-sc-pop [data-cc-c="2"]', 'nomatch');
  await page.check('.cm-sc-pop .cm-cc-both'); await page.check('.cm-sc-pop .cm-cc-first'); await press('search');
  if (!/This step is right/.test(await res('search'))) fail(`step 2 right should pass: "${await res('search')}"`);
  // step 3
  const answers = await page.evaluate(() => CM_CONFLICT_CHECK.READS.map(r => r.a));
  for (let i = 0; i < answers.length; i++) await page.selectOption(`.cm-sc-pop [data-cc-r="${i}"]`, i === 3 ? 'clear' : answers[i]);
  await press('read'); t = await res('read');
  if (!/Not yet/.test(t) || !/Result 4: “Clear” is not the right reading: re-read the rule/.test(t)) fail(`step 3 should say which result was misread and point to the rule: "${t}"`);
  if (/Unsure|treat it as a hit/.test(t)) fail(`step 3 should not give the right reading away: "${t}"`);
  await page.selectOption('.cm-sc-pop [data-cc-r="3"]', answers[3]); await press('read');
  if (!/This step is right/.test(await res('read'))) fail(`step 3 right should pass: "${await res('read')}"`);
  // step 4 and 5 in CaseWorX: a reason, never a crash (the test server has no CMS)
  await press('open'); await page.waitForTimeout(1200); t = await res('open');
  if (!/Not yet/.test(t) || t.length < 40) fail(`✔ Check in CaseWorX should give a plain reason when CaseWorX can't be read: "${t}"`);
  await page.fill('.cm-sc-pop .cm-cc-note', 'Conflict check on John Doe, Robert Smith and Margaret Doe: clear.'); await press('log');
  t = await res('log');
  if (!/host driver/.test(t) || !/date it was run/.test(t) || !/Who ran it/.test(t) || !/carriers you checked by hand/.test(t)) fail(`step 5 should say what the note is missing: "${t}"`);
  const FULL = 'Conflict Check run 02/09/2026 12:40 p.m., before the matter was opened: John Doe, Robert Smith, Kevin Alvarez, Margaret Doe searched both ways round; Keystone Mutual, Harbor Point and Cardinal State Mutual by hand; No files match on each: clear. Run and cleared by C. Walker.';
  await page.fill('.cm-sc-pop .cm-cc-note', FULL.replace('No files match on each: clear', 'HIT on Robert Smith, escalated')); await press('log');
  t = await res('log');
  if (!/reports a hit\. On a hit the matter is not opened/.test(t)) fail(`step 5: a note reporting a hit should fail, saying a hit opens nothing to log on: "${t}"`);
  await page.fill('.cm-sc-pop .cm-cc-note', FULL); await press('log');
  if (!/This step is right/.test(await res('log'))) fail(`step 5 right should pass: "${await res('log')}"`);
  await press('log', 'cms'); await page.waitForTimeout(1200);
  // step 6
  await page.selectOption('.cm-sc-pop .cm-cc-panel', 'self'); await press('panel');
  if (!/Escalate to attorney/.test(await res('panel'))) fail(`step 6: waving a ⚖ match through should be sent to the attorney: "${await res('panel')}"`);
  await page.selectOption('.cm-sc-pop .cm-cc-panel', 'none'); await press('panel');
  if (!/This step is right/.test(await res('panel'))) fail('step 6 right should pass');
  // closes with Esc; reopened, its results are still there (memory only)
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  if (await page.$('.cm-sc-pop')) fail('Esc should close the walkthrough');
  await page.click('#lessonSlideWrap .cm-sc-open'); await page.waitForTimeout(200);
  if (!/This step is right/.test(await res('names'))) fail('reopened in the same visit, the walkthrough should still show its results');
  await page.click('.cm-sc-pop .cm-sc-x'); await page.waitForTimeout(150);
  if (await page.$('.cm-sc-pop')) fail('✕ should close the walkthrough');

  // nothing the day is scored on changed, and nothing was sent but the read-only step check
  page.off('request', onReq);
  const after = await snap();
  if (after !== before) fail(`checking the steps changed what the trainee's day is scored on (progress, submissions, the Case Flow record or localStorage):\n    before ${before.slice(0, 300)}\n    after  ${after.slice(0, 300)}`);
  const other = sent.filter(x => !/\/api\/cms-file \{"action":"conflictSteps"\}/.test(x) && !/\/api\/storage\/get/.test(x));
  if (other.length) fail(`checking the steps sent something besides the read-only "conflictSteps": ${other.join(' | ')}`);
  if (!sent.some(x => /conflictSteps/.test(x))) fail('✔ Check in CaseWorX sent no read');

  // the 🧪 Practice Lab's Open the Matter page carries it too
  await page.evaluate(() => { const d = DAYS.find(x => x.cf && x.cf.n === 1); cmTaskLab.open(d.id, d.lessons.findIndex(l => l.cf && l.cf.block.id === 'd1m1-open')); });
  await page.waitForTimeout(800);
  if (!(await page.$('#lessonSlideWrap .cm-sc-open'))) fail('Open the Matter\'s page in the 🧪 Practice Lab should carry the walkthrough');
  await page.evaluate(() => { const d = DAYS.find(x => x.cf && x.cf.n === 1); cmTaskLab.open(d.id, d.lessons.findIndex(l => l.cf && l.cf.block.id === 'd1m1-drive')); });
  await page.waitForTimeout(800);
  // (every other activity carries its own ✔ Step checks, js/cm-step-checks-tasks.js: never the walkthrough)
  if (/Conflict Check/.test(await page.evaluate(() => { const b = document.querySelector('#lessonSlideWrap .cm-sc-open'); return b ? b.textContent : ''; }))) fail('another activity\'s page should not carry the walkthrough');

  // the per-step checks are reusable (js/cm-step-checks.js): another activity registers its own steps, data only, and its page
  // gets its own button and panel, with what's missing, while the Conflict Check's results stay its own
  const reg = await page.evaluate(async () => {
    const seen = [];
    cmStepChecks.register('d1m1-drive', { button: '✔ Folder checks', title: 'Folders, step by step', steps: [
      { id: 'top', task: 0, label: 'The client folder', html: () => '<input type="text" class="zz-in">', check: (ctx) => { seen.push(ctx.blockId); return ctx.val('.zz-in') === 'Doe, John' ? { ok: true, notes: ['Named the firm\'s way.'] } : { ok: false, feedback: ['The folder named Last, First'] }; } },
      { id: 'later', task: { 'd1m1-drive': 1 }, label: 'A read', check: () => Promise.resolve({ ok: false, feedback: ['Not read yet'] }) }] });
    await new Promise(r => setTimeout(r, 300));
    const btn = document.querySelector('#lessonSlideWrap .cm-sc-open'); if (!btn) return { btn: false };
    const label = btn.textContent; btn.click(); await new Promise(r => setTimeout(r, 200));
    const p = document.querySelector('.cm-sc-pop'), out = { btn: true, label, title: p && p.querySelector('h4').textContent, steps: p ? p.querySelectorAll('.cm-sc-step').length : 0 };
    p.querySelector('[data-sc-go="top"]').click(); await new Promise(r => setTimeout(r, 100));
    out.wrong = p.querySelector('[data-sc-res="top"]').innerText;
    p.querySelector('.zz-in').value = 'Doe, John'; p.querySelector('[data-sc-go="top"]').click(); await new Promise(r => setTimeout(r, 100));
    out.right = p.querySelector('[data-sc-res="top"]').innerText;
    out.async = (await cmStepChecks.check('d1m1-drive', 'later')).feedback.join();
    out.seen = seen; out.has = [cmStepChecks.has('d1m1-drive'), cmStepChecks.has('d1m1-cc'), cmStepChecks.has('d9-none')];
    out.tasks = JSON.stringify(cmStepChecks.taskStates('d1m1-drive', ['a', 'b', 'c']));
    out.cc = Object.keys(cmConflictCheck.results()).sort().join(); out.mine = Object.keys(cmStepChecks.results('d1m1-drive')).sort().join();
    cmStepChecks.close(); return out; });
  if (!reg.btn || reg.label !== '✔ Folder checks' || reg.title !== 'Folders, step by step' || reg.steps !== 2) fail(`a registered activity doesn't get its own button and panel: ${JSON.stringify(reg)}`);
  else {
    if (!/Not yet/.test(reg.wrong) || !/Last, First/.test(reg.wrong) || !/This step is right/.test(reg.right) || !/firm's way/.test(reg.right) || reg.async !== 'Not read yet') fail(`a registered step's check doesn't say right, or what's missing: ${JSON.stringify(reg)}`);
    if (reg.seen[0] !== 'd1m1-drive' || reg.has.join() !== 'true,true,false') fail(`the registry's ctx or has() is wrong: ${JSON.stringify(reg)}`);
    if (reg.tasks !== '[true,false,null]') fail(`the Your Task states a submit confirm is told aren't [finished, unfinished, unknown]: ${reg.tasks}`);
    if (reg.mine !== 'later,top' || /top|later/.test(reg.cc)) fail(`two activities' results are mixed: ${JSON.stringify(reg)}`);
  }

  await browser.close();
  if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  console.log(`🧭 The Conflict Check walkthrough: on Day 1's Conflict Check slide and Open the Matter's lab page only; six steps, each with how to do it in CaseWorX and its own check (wrong: what's missing; right: ✓), 16px bold, Esc and ✕ close it; checking every step left the trainee's progress, submissions, Case Flow record and localStorage unchanged and sent only the read-only conflictSteps request(s).`);
})().catch(e => { console.error(e); process.exit(1); });
