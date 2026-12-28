// @check node — 🗂 The CMS Case File counts core items only: the 10-point items make each day's score; a 5-point item is a 💡 optional tip that never lowers it
// The owner: "let's go easy on the case files, trainees find it hard to comply in a timely manner" — "Core items only".
// worker-cms-file.js grades John Doe's file day by day; only its CRITICAL (10-point) items count. Checks:
// 1. the rubric: each day has core items, and the core points per day are what the course says (Day 1–5);
// 2. a file with every Day 1 core item right and no 5-point items scores 100% for Day 1, its Knowledge Check passed
//    (closed) and open; each 5-point item it lacks is marked optional with a "💡 Optional" note, never "Missing", and is
//    not in the day's missing count; for every day, a result with each core item right scores 100 whatever its optional
//    items read;
// 3. a missing or wrong 5-point item never lowers the score, and a right one never lifts it past the core points;
// 4. a missing 10-point item does lower it (closed day: 0 and "Missing"; open day: still to do, counting 0), and the
//    core rules stand: a wrong core value counts 0; a closed day's core item once in the file stays credited;
// 5. a result kept before (cmsread:<id>, scored over every item, a 5-point item "Missing") is scored by the core rule as
//    it is served (coreRule, on the "mine" and "reportAll" actions), so the trainee, the Scorecard and the batch sheet agree;
// 6. what the trainee sees (js/cm-cms-file.js html through js/cm-cms-read.js, run here in a sandbox): the day's % is the core
//    items', each optional item is labelled "💡 Optional", and none is under "What your file is missing" or counted missing.
// Usage: node .github/scripts/cms-core-items.mjs
import path from 'node:path'; import fs from 'node:fs'; import vm from 'node:vm'; import { pathToFileURL } from 'node:url';
const M = await import(pathToFileURL(path.resolve('worker-cms-file.js')).href);
const failures = []; const fail = (m) => failures.push(m);

// ---------- 1. the rubric ----------
const CORE = { 1: [4, 40], 2: [21, 210], 3: [11, 110], 4: [11, 110], 5: [12, 120] }, OPT = { 1: 38, 2: 20, 3: 2, 4: 4, 5: 4 };
for (let d = 1; d <= 5; d++) {
  const its = M.RUBRIC.filter((x) => x.day === d), core = its.filter((x) => M.CRITICAL.has(x.id));
  if (core.length !== CORE[d][0] || core.reduce((t, x) => t + x.pts, 0) !== CORE[d][1]) fail(`Day ${d}: ${core.length} core items worth ${core.reduce((t, x) => t + x.pts, 0)} points, not ${CORE[d][0]} worth ${CORE[d][1]}`);
  if (its.length - core.length !== OPT[d]) fail(`Day ${d}: ${its.length - core.length} optional items, not ${OPT[d]}`);
  if (core.some((x) => x.pts !== 10) || its.some((x) => !M.CRITICAL.has(x.id) && x.pts !== 5)) fail(`Day ${d}: a core item isn't worth 10 or an optional one 5`);
}

// ---------- 2. a core-only file ----------
// (Day 1's core items: the Date of Loss, the SOL, the client's position, the SOL docketed; nothing else. The PD claim is
// optional: no Day 1 activity asks for it, so it can't be graded)
const coreDay1 = () => ({
  clientName: 'Doe John', dateOfLoss: '02/06/2026', sol: '02/06/2028',
  profile: { narrative: 'Front-seat passenger in the 2020 Ford Escape; T-boned at the all-way stop.' },
  keyed: { 'kx-pd-claim': { against: 'Robert Smith', carrier: 'Keystone Mutual', liability: 'Accepted 02/17/2026', adjuster: 'Leah Moran', limit: '$25,000', rental: '$42.00/day' } },
  keyedRows: { 'kx-parties': [{ Role: 'Client (passenger)', 'Full Name': 'John Doe', 'Vehicle / Location': 'Front-seat passenger' }] },
  tasks: [{ date: '02/06/2028', staff: 'JD', text: 'SOL 02/06/2028' }]
});
const fcase = (F) => ({ id: 'c9', caseId: 'LSH-2026-MVA-000900', clientName: 'John Doe', phase: 'Intake', updatedAt: '2026-11-03T10:00:00Z', content: { inputs: [], sels: [] }, fields: F });
const gradeF = (F, who) => M.gradeCase({ key: 'jd', found: true, status: 'Approved', cases: [fcase(F)] }, who);
const OPEN1 = { key: 'jd', cf: { caseYear: 2026 }, closed: [], open: 1 }, CLOSED1 = { key: 'jd', cf: { caseYear: 2026 }, closed: [1], open: 2 };
const day1 = (r) => r.days.find((d) => d.n === 1), item = (r, id) => day1(r).items.find((i) => i.id === id) || {};
const off = (d) => d.items.filter((i) => M.CRITICAL.has(i.id) && i.pct !== 100).map((i) => `${i.id} ${i.pct} ${i.note}`).join(' | ');
for (const [who, label] of [[CLOSED1, 'passed'], [OPEN1, 'open']]) {
  const r = gradeF(coreDay1(), who), d = day1(r);
  if (d.pct !== 100) fail(`a file with every Day 1 core item right and no 5-point items reads ${d.pct}% (Day 1 ${label}): ${off(d)}`);
  if (d.due !== 40 || d.earned !== 40) fail(`Day 1's points aren't the core items' 40: ${d.earned} / ${d.due}`);
  if (d.missing !== 0) fail(`Day 1 ${label} counts ${d.missing} missing though every core item is in the file`);
  const opt = d.items.filter((i) => !M.CRITICAL.has(i.id));
  if (opt.some((i) => i.optional !== true)) fail(`a 5-point item isn't marked optional: ${opt.filter((i) => i.optional !== true).map((i) => i.id)}`);
  const lacking = opt.filter((i) => i.pct == null);
  if (lacking.length < 25) fail(`the core-only file should lack most optional items, it lacks ${lacking.length}`);
  for (const i of lacking) {
    if (/missing/i.test(i.note) || /missing/i.test(i.noteMe) || !/💡 Optional/.test(i.note) || !/💡 Optional/.test(i.noteMe)) { fail(`an optional item the file lacks isn't a 💡 Optional tip (Day 1 ${label}): ${i.id} "${i.note}" / "${i.noteMe}"`); break; }
  }
  if (d.optional !== opt.filter((i) => !(i.pct >= 100)).length) fail(`the day's optional count ${d.optional} isn't its optional items not in the file`);
}
// every day: core items all right → 100, whatever the optional items read
{ const r = gradeF({ clientName: 'John Doe' }, { key: 'jd', cf: { caseYear: 2026 }, closed: [1, 2, 3, 4], open: 5 });
  if (r.days.length !== 5) fail(`a trainee on Day 5 isn't graded on 5 days: ${r.days.length}`);
  for (const d of r.days) {
    const items = d.items.map((i) => (M.CRITICAL.has(i.id) ? Object.assign({}, i, { pct: 100, pending: false }) : Object.assign({}, i, { pct: i.pct == null ? null : 0, wrong: true })));
    const p = M.ptsOf(items);
    if (p.pct !== 100 || p.due !== CORE[d.n][1] || p.missing !== 0) fail(`Day ${d.n} with every core item right reads ${p.pct}% (${p.earned} / ${p.due}, ${p.missing} missing)`);
    if (!(d.pct <= 5)) fail(`Day ${d.n} of a file with only the client's name reads ${d.pct}%`);
  } }

// ---------- 3. a 5-point item never lowers the score, nor lifts it ----------
{ const F = coreDay1(); F.profile.dob = '08/14/1990'; F.police = { reportNumber: 'RPD-26-018824' };   // the planted DOB and the transposed report number: both 5-point items, wrong
  const r = gradeF(F, CLOSED1), d = day1(r), dob = item(r, 'd1-dob');
  if (dob.pct !== 0 || !dob.wrong || dob.optional !== true) fail(`a wrong DOB isn't read as wrong and optional: ${JSON.stringify(dob)}`);
  if (d.pct !== 100 || d.missing !== 0) fail(`a wrong 5-point item lowers Day 1 to ${d.pct}% (${d.missing} missing)`); }
{ const F = coreDay1(); F.profile.dob = '08/14/1991'; F.profile.email = 'john.doe@example.com';
  const r = gradeF(F, CLOSED1), d = day1(r);
  if (item(r, 'd1-dob').pct !== 100) fail('a right DOB isn\'t credited (as an optional item in the file)');
  if (d.pct !== 100 || d.earned !== 40 || d.due !== 40) fail(`a right 5-point item changes Day 1's points: ${d.earned} / ${d.due} (${d.pct}%)`); }

// ---------- 4. a missing 10-point item lowers it ----------
{ const F = coreDay1(); F.profile = {}; F.keyedRows = {};
  const rc = gradeF(F, CLOSED1), dc = day1(rc), sc = item(rc, 'd1-position');
  if (sc.pct !== 0 || !/Missing/.test(sc.note) || sc.optional) fail(`a closed day's missing core item doesn't count 0 as Missing: ${JSON.stringify(sc)}`);
  if (dc.pct !== 75 || dc.missing !== 1) fail(`Day 1 without the client's position reads ${dc.pct}% with ${dc.missing} missing, not 75% with 1`);
  const ro = gradeF(F, OPEN1), so = item(ro, 'd1-position');
  if (!so.pending || so.pct !== null || so.note !== 'Still to do' || day1(ro).pct !== 75) fail(`an open day's missing core item isn't still to do (counting 0): ${JSON.stringify(so)} ${day1(ro).pct}%`); }
{ const F = coreDay1(); F.tasks = [];   // (the SOL in the file but not on the calendar: half, on the wrong screen)
  const t = item(gradeF(F, CLOSED1), 'd1-sol-cal'); if (t.pct !== 50) fail(`a core item on the wrong screen doesn't count half: ${JSON.stringify(t)}`); }
{ const F = coreDay1(); F.sol = '02/06/2029'; const r = gradeF(F, CLOSED1), s = item(r, 'd1-sol');
  if (s.pct !== 0 || !(day1(r).pct < 100)) fail(`a wrong SOL doesn't count 0: ${JSON.stringify(s)} ${day1(r).pct}%`); }
{ const prev = gradeF(coreDay1(), CLOSED1), F = coreDay1(); F.profile = {}; F.keyedRows = {};
  const next = M.keepBest(gradeF(F, CLOSED1), prev), i = item(next, 'd1-position');
  if (i.pct !== 100 || day1(next).pct !== 100) fail(`a closed day's core item once in the file isn't kept credited: ${JSON.stringify(i)}`);
  const op = item(M.keepBest(gradeF(coreDay1(), CLOSED1), JSON.parse(JSON.stringify(Object.assign({}, prev, { days: prev.days.map((d) => Object.assign({}, d, { items: d.items.map((x) => (x.id === 'd1-dob' ? Object.assign({}, x, { pct: 0, note: 'Missing: Day 1 is passed without it' }) : x)) })) })))), 'd1-dob');
  if (op.pct === 0 || /Missing/.test(op.note)) fail(`an optional item kept at 0 is carried as "Missing": ${JSON.stringify(op)}`); }

// ---------- 5. a result kept before, scored by the core rule as it is served ----------
{ const g = gradeF(coreDay1(), CLOSED1), old = JSON.parse(JSON.stringify(g));
  // (the old shape: no optional mark, a 5-point item the file lacks "Missing: Day 1 is passed without it", the day over every item)
  old.days.forEach((d) => { d.items.forEach((i) => { delete i.optional; if (i.pct == null) Object.assign(i, { pct: 0, earned: 0, pending: undefined, note: 'Missing: Day 1 is passed without it', noteMe: 'Missing: Day 1 is passed without it' }); });
    const tot = d.items.reduce((t, i) => t + i.pts, 0), e = d.items.reduce((t, i) => t + i.pts * (i.pct || 0), 0) / 100; Object.assign(d, { pct: Math.round(100 * e / tot), due: tot, total: tot, earned: e, missing: d.items.filter((i) => i.pct === 0).length }); });
  old.pct = old.days[0].pct;
  if (!(old.days[0].pct < 50)) fail(`the old-rule result should read low: ${old.days[0].pct}%`);
  const now = M.coreRule(JSON.parse(JSON.stringify(old))), d = now.days[0];
  const mean = Math.round(now.days.reduce((t, x) => t + x.pct, 0) / now.days.length);
  if (d.pct !== 100 || now.pct !== mean || d.due !== 40 || d.missing !== 0) fail(`a result kept before isn't scored by the core rule as it is served: ${d.pct}% (${d.earned} / ${d.due}, ${d.missing} missing), overall ${now.pct}%`);
  if (d.items.some((i) => !M.CRITICAL.has(i.id) && (i.optional !== true || /^Missing/.test(i.note)))) fail('a result kept before still shows a 5-point item as Missing, or not optional');
  if (JSON.stringify(M.coreRule(JSON.parse(JSON.stringify(now)))) !== JSON.stringify(now)) fail('coreRule isn\'t the same the second time (it must be safe to apply to a result already scored)');
  const src = fs.readFileSync('worker-cms-file.js', 'utf8');
  if (!/result: coreRule\(result\)/.test(src) || !/results\[id\] = coreRule\(r\)/.test(src)) fail('the "mine" and "reportAll" actions don\'t serve the result through coreRule'); }

// ---------- 6. what the trainee sees ----------
{ const ctx = { console, Date, Math, JSON, Object, Array, String, Number, Set, Map, RegExp, Promise, isNaN, isFinite, parseInt, setTimeout, clearTimeout };
  ctx.window = ctx; ctx.addEventListener = () => {};
  ctx.document = { createElement: () => ({ set textContent(v) {}, setAttribute() {} }), head: { appendChild() {} } };
  ctx.DAYS = [1, 2, 3, 4, 5].map((n) => ({ id: `cf${n}`, title: `Case Flow Day ${n} · Day ${n}`, cf: { n } }));
  ctx.CM_CASE_FLOW = { days: [], sequence: [] };
  ctx.state = { traineeId: 'jd', isAdmin: false, view: 'scorecard' };
  vm.createContext(ctx);
  for (const f of ['js/cm-cms-file.js', 'js/cm-cms-read.js']) vm.runInContext(fs.readFileSync(f, 'utf8'), ctx, { filename: f });
  const R = M.coreRule(gradeF(Object.assign(coreDay1(), { profile: {}, keyedRows: {}, keyed: {} }), CLOSED1));   // (no PD claim either: Day 2 reads it)   // Day 1 passed: one core item missing, most optional items not in the file
  ctx.cmCmsRead.state.mine = R; ctx.cmCmsRead.state.mineAt = Date.now();
  // (core items only: the Case ID logged and the documents filed are left out of the card's %: 30 of 40)
  const c = { rec: { id: 'jd', dayProgress: { cf1: { done: true } } }, cf: { days: { 1: { passed: true } } }, data: { 'case-flow': { work: { 'd1m1-open': { tool: 'cms', ref: 'LSH-2026-MVA-000900', at: '2026-11-03T10:00:00Z' } } } } };
  const res = ctx.cmCmsFile.compute(c), d = res.days.find((x) => x.n === 1);
  if (!d || d.pct !== 75) fail(`the trainee card's Day 1 isn't the core items' points alone (30 / 40), the Case ID and documents left out: ${d && d.pct}%`);
  if (d && d.areas.some((a) => a.items.some((i) => i.doc || /Case ID logged/.test(i.name || '')))) fail('the trainee card still counts a document filed or the Case ID logged in the CMS file %');
  if (!d || d.missing !== 1) fail(`the trainee card counts ${d && d.missing} missing, not the 1 core item`);
  const h = ctx.cmCmsFile.html(res, true), miss = (/What your file is missing[\s\S]*?<\/table>/.exec(h) || [''])[0];
  if (!/💡 Optional/.test(h)) fail('the trainee\'s card doesn\'t label the optional items "💡 Optional"');
  if (!miss || !/The client's position in the vehicle/.test(miss.replace(/&#39;/g, "'"))) fail('the missing core item (the client\'s position) isn\'t under "What your file is missing"');
  const optHints = d.areas.flatMap((a) => a.items).filter((i) => i.optional).map((i) => i.hint);
  if (!optHints.length) fail('the trainee card carries no optional item');
  const inMiss = optHints.filter((t) => t && miss.includes(t.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;')));
  if (inMiss.length) fail(`an optional item is under "What your file is missing": ${inMiss.slice(0, 3).join(' | ')}`);
  const sum1 = (/<b>Day 1<\/b>[\s\S]*?<\/summary>/.exec(h) || [''])[0], sum2 = (/<b>Day 2<\/b>[\s\S]*?<\/summary>/.exec(h) || [''])[0];
  if (!/<i>1 to add</.test(sum1)) fail(`Day 1's summary counts optional items as "to add": ${sum1}`);
  if (!/<i>21 to add/.test(sum2)) fail(`Day 2 (open) isn't its 21 core items to add: ${sum2}`);
  if (!/Only the core items count/.test(h)) fail('the trainee\'s card doesn\'t explain that only the core items count'); }

if (failures.length) { console.error('CMS core items check FAILED:\n- ' + failures.join('\n- ')); process.exit(1); }
console.log('CMS core items check passed (Day 1–5 core items 4/21/11/11/12 at 10 points, 40/210/110/110/120 points; a core-only file 100%; a missing or wrong 5-point item never lowers the score nor a right one lifts it; a missing 10-point item does; a result kept before scored by the core rule as served; the trainee sees optional items as 💡 Optional, never missing).');
