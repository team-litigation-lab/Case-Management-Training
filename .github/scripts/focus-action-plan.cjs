// @check browser — The 🎯 Focus on table names the kind of each grade: a Skill Activity not handed in to the AI Grader never reads as an Action Plan at 0%, its own Action Plan's grade is shown, and a hand-in waiting for its grade is not "not handed in"
// The owner, on a trainee's 🎯 Focus on rows "Opening John Doe's File in the CMS · Care/Action Plan Quality · 0% · Not
// done: not handed in to the grader yet": "Why are action plan grades not showing accurately here". Those 0% rows were
// Skill Activities never sent to the AI Grader, but the Area column showed only the dimension they count in (Care/Action
// Plan Quality), so they read as Action Plans at 0%, and the Action Plan the trainee did hand in was nowhere on the row.
// js/cm-scorecard.js now:
//   1. the Area column names the grade (🧪 Skill Activity (AI Grader), 📝 Action Plan, …) over its dimension;
//   2. a Skill Activity not handed in whose 📝 Action Plan is handed in says so on its row, with the plan's own grade (the
//      required steps it holds), and that plan counts by its steps, never as "isn't handed in";
//   3. an activity handed in and waiting for its grade (cf-ai-grades handIn) is not undone (no 0), as one whose grading
//      didn't come back (failed) already wasn't.
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const R = await page.evaluate(() => {
    const SC = window.cmScorecard, CF = window.CM_CASE_FLOW || {}, N = (window.CM_CF_EXHIBITS || {}).notes || {};
    if (!SC || !SC.model) return { err: 'window.cmScorecard.model is missing' };
    const d1 = DAYS.find((d) => d.cf && d.cf.n === 1), blocks = {};
    (CF.days || []).forEach((x) => (x.modules || []).forEach((m) => (m.blocks || []).forEach((b) => { if (b && b.id) blocks[b.id] = b; })));
    const sd = (CF.sequence || []).find((s) => s.n === 1) || {}, ids = [].concat(...(sd.phases || []).map((ph) => ph.blocks || []));
    const acts = ids.filter((id) => blocks[id] && blocks[id].kind === 'activity' && !/-drive$/.test(id));
    // the voicemail activity (its Notes & Action Plan), the CMS activity, and another Day 1 activity handed in, waiting for its grade
    const vm = acts.find((id) => ((N[id] || {}).plan || {}).required), open = acts.find((id) => /File in the CMS/.test(blocks[id].title || ''));
    const wait = acts.find((id) => id !== vm && id !== open);
    if (!vm || !open || !wait) return { err: `Day 1 should have a voicemail activity with an Action Plan, the CMS activity and another one: ${JSON.stringify(acts)}` };
    const req = N[vm].plan.required.length, got = 2, at = '2026-12-28T15:00:00Z';
    const planGot = N[vm].plan.required.map((q, i) => i < got);
    const data = {
      'drive-setup': { score: 100, ok: true, attempts: 1, at },
      'case-flow': { notes: { [vm]: { tx: 'John Doe called…', txAt: at, txGot: [true], plan: 'Call John back…', planAt: at, planGot, mails: {} } } },
      'cf-ai-grades': { v: 1, blocks: { [wait]: { draft: 'My work on the activity.', handIn: { open: [], at } } } }
    };
    const ctx = { rec: { id: 'zz-focus-ap', dayProgress: { [d1.id]: { done: true, score: 100, history: [{ score: 100 }], at } } }, cf: { days: {} }, data, fb: {} };
    const m = SC.model.compute(ctx), d1i = m.items.filter((x) => x.day === 1);
    const title = (id) => String(blocks[id].title || id).trim(), wq = (id) => d1i.find((x) => x.group === '🧪 Work quality' && x.name === title(id));
    const plans = d1i.filter((x) => x.group === '📝 Action Plan');
    // the 🎯 Focus on box of these three rows (the voicemail activity, its Action Plan, the CMS activity)
    let focus = null;
    if (typeof SC.focus === 'function') {
      const rows = [wq(vm), wq(open)].concat(plans).filter(Boolean), div = document.createElement('div');
      div.innerHTML = SC.focus({ items: rows, gate: { breaches: [] } });
      focus = [...div.querySelectorAll('tbody tr')].map((tr) => ({ item: tr.querySelector('.bs-fo-i').textContent.trim(), kind: ((tr.querySelector('.bs-fo-a .bs-fo-k') || {}).textContent || '').trim(),
        dim: ((tr.querySelector('.bs-fo-a .bs-fo-dim') || {}).textContent || '').trim(), area: tr.querySelector('.bs-fo-a').textContent.trim(), note: tr.querySelector('.bs-fo-x').textContent.trim() }));
    }
    return { vm, open, wait, req, got, vmT: title(vm), openT: title(open), waitT: title(wait), vmItem: wq(vm) || null, openItem: wq(open) || null, waitItem: wq(wait) || null,
      plans: plans.map((x) => ({ name: x.name, pct: x.pct, note: x.note })), focus };
  });
  if (R.err) fail(R.err);
  else {
    const pct = Math.round(100 * R.got / R.req);
    // 2. the voicemail activity, not handed in to the AI Grader: 0, and its row names its Action Plan's own grade
    if (!R.vmItem || R.vmItem.pct !== 0) fail(`${R.vmT}, not handed in to the AI Grader, should count 0 under 🧪 Work quality: ${JSON.stringify(R.vmItem)}`);
    else if (!/AI Grader/.test(R.vmItem.note) || !R.vmItem.note.includes(`📝 Action Plan is handed in: ${R.got} of ${R.req} required steps (${pct}%)`))
      fail(`${R.vmT}'s 0 should say it is the AI Grader's (not handed in) and give its Action Plan's own grade (${R.got} of ${R.req} required steps, ${pct}%): "${R.vmItem.note}"`);
    // its Action Plan, handed in: counted by its steps, never as not handed in
    if (R.plans.length !== 1 || R.plans[0].pct !== pct || /isn't handed in/.test(R.plans[0].note)) fail(`Day 1's Action Plan, handed in with ${R.got} of ${R.req} steps, should count ${pct}% once: ${JSON.stringify(R.plans)}`);
    // the CMS activity, not handed in, no Action Plan: its 0 says the AI Grader and names no plan
    if (!R.openItem || R.openItem.pct !== 0 || !/^Not handed in to the AI Grader yet/.test(R.openItem.note) || /Action Plan/.test(R.openItem.note))
      fail(`${R.openT}, not handed in, should count 0 with "Not handed in to the AI Grader yet" (and no Action Plan): ${JSON.stringify(R.openItem)}`);
    // 3. handed in, waiting for its grade: not undone
    if (R.waitItem) fail(`${R.waitT}, handed in and waiting for its grade, should not count 0 as not handed in: ${JSON.stringify(R.waitItem)}`);
    // 1. the 🎯 Focus on rows: the kind of grade over its dimension
    if (!R.focus) fail('window.cmScorecard.focus (the 🎯 Focus on box of a model) is missing');
    else {
      const row = (t) => R.focus.find((x) => x.item === t);
      const v = row(R.vmT), o = row(R.openT), p = R.focus.find((x) => x.kind === '📝 Action Plan');
      [[v, R.vmT], [o, R.openT]].forEach(([x, t]) => {
        if (!x) fail(`the Focus on table has no row for ${t}: ${JSON.stringify(R.focus)}`);
        else if (x.kind !== '🧪 Skill Activity (AI Grader)' || x.dim !== 'Care/Action Plan Quality') fail(`${t}'s Area should read "🧪 Skill Activity (AI Grader)" over "Care/Action Plan Quality", not "${x.area}"`); });
      if (!p) fail(`the Action Plan's row should read "📝 Action Plan" in its Area: ${JSON.stringify(R.focus)}`);
      else if (p.dim !== 'Care/Action Plan Quality' || !/required steps/.test(p.note)) fail(`the Action Plan's row should count in Care/Action Plan Quality with its steps: ${JSON.stringify(p)}`);
      if (v && !v.note.includes(`📝 Action Plan is handed in: ${R.got} of ${R.req} required steps`)) fail(`${R.vmT}'s Focus row should show its Action Plan's grade: "${v.note}"`);
    }
  }
  await browser.close();
  if (failures.length) { console.error('Focus on Action Plan check FAILED:\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log(`Focus on Action Plan check passed: ${R.vmT} reads "🧪 Skill Activity (AI Grader)" at 0 with its Action Plan's own ${Math.round(100 * R.got / R.req)}% on the row; the Action Plan reads "📝 Action Plan"; ${R.waitT}, handed in and waiting, is not undone`);
})().catch((e) => { console.error(e); process.exit(1); });
