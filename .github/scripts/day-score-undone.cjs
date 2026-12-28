// @check browser — A day's score never reads 100% while its work is undone: a reached day's Skill Activities not handed in, its Action Plan and its documents count 0, and so does the CMS read's entries still to do
// The owner: "it should not show 100% if the work is incomplete". js/cm-scorecard.js MODEL (the 100-point model, the Day n %
// of 🏅 Scores): a trainee with Day 1's Knowledge Check at 100% and the firm's folders at 100%, but no Skill Activity graded,
// the Action Plan not handed in and no document filed, reads well below 100% on Day 1, with each undone activity, the Action
// Plan and each document due listed at 0; the same day with a CMS read whose entries are all still to do stays as low, not
// 100 (core items only: the read's items replace the course's own CMS rows, the Case ID logged among them, so it may read a
// point either side of the day without the read, never more than its undone work allows). A day not reached (Day 3) has no score.
const { chromium } = require('playwright');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', (e) => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const R = await page.evaluate(() => {
    const M = cmScorecard.model, d1 = DAYS.find((d) => d.cf && d.cf.n === 1);
    const ctx = (data) => ({ rec: { id: 'zz-undone', dayProgress: { [d1.id]: { done: true, score: 100, history: [{ score: 100 }], at: '2026-12-19T12:00:00Z' } } }, cf: { days: {} }, data, fb: {} });
    const base = { 'drive-setup': { score: 100, ok: true, attempts: 1, at: '2026-12-19T10:00:00Z' } };
    const day1 = (m) => m.days.find((x) => x.n === 1);
    const a = M.compute(ctx(Object.assign({}, base)));
    const zeros = a.items.filter((x) => x.day === 1 && x.pct === 0).map((x) => x.group + ': ' + x.name);
    // the same day, its CMS read (every entry still to do)
    const R0 = window.cmCmsRead;
    let b = null;
    if (R0) { const was = { isAdmin: state.isAdmin, res: R0.state.res, at: R0.state.at };
      state.isAdmin = true; R0.state.at = Date.now();
      R0.state.res = { 'zz-undone': { status: 'graded', key: 'zz-undone', days: [{ n: 1, items: [{ id: 'x1', area: 'parties', name: 'Smith', hint: 'The driver', pts: 5, pct: null, pending: true }, { id: 'x2', area: 'ins', name: 'BI', hint: 'The BI carrier', pts: 10, pct: null, pending: true }] }] } };
      try { b = M.compute(ctx(Object.assign({}, base))); } finally { state.isAdmin = was.isAdmin; R0.state.res = was.res; R0.state.at = was.at; } }
    return { S: day1(a).S, zeros, S3: (a.days.find((x) => x.n === 3) || {}).S, cms: b && day1(b).S };
  });
  if (R.S == null) fail('Day 1 has no score with its Knowledge Check at 100%');
  else if (R.S >= 100) fail(`Day 1 reads ${R.S}% with no activity graded, the Action Plan not handed in and nothing filed`);
  else if (R.S > 60) fail(`Day 1 reads ${R.S}%: its undone work doesn't count 0`);
  if (!R.zeros.some((z) => /🧪 Work quality/.test(z))) fail(`no undone Skill Activity of Day 1 counts 0: ${JSON.stringify(R.zeros)}`);
  if (!R.zeros.some((z) => /📝 Action Plan/.test(z))) fail(`Day 1's Action Plan not handed in doesn't count 0: ${JSON.stringify(R.zeros)}`);
  if (!R.zeros.some((z) => /🗂 CMS filing/.test(z))) fail(`Day 1's documents not filed don't count 0: ${JSON.stringify(R.zeros)}`);
  if (R.S3 != null) fail(`Day 3, not reached, has a score (${R.S3}%)`);
  if (R.cms == null) fail('the day with a CMS read has no score');
  else if (R.cms >= 100 || R.cms > 60 || Math.abs(R.cms - R.S) > 3) fail(`with a CMS read whose entries are all still to do, Day 1 reads ${R.cms}% (without the read ${R.S}%)`);
  await browser.close();
  if (failures.length) { console.error('Day score undone-work check FAILED:\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log(`Day score undone-work check passed: Day 1 reads ${R.S}% (${R.zeros.length} undone items at 0), ${R.cms}% with a CMS read still to do; Day 3, not reached, has no score`);
})().catch((e) => { console.error(e); process.exit(1); });
