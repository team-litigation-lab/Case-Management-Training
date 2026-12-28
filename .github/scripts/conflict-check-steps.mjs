// @check node — Day 1's Conflict Check: its lesson (d1m1-cc) is taught before the matter is opened and names every party, and its 🧭 walkthrough grades each step (names, search, reading the result, the matter, the Case Note, the ⚖ panel) without ever changing the day's score
// The owner: trainees were confused by the Conflict Check (whose names, in what order, how to run it in CaseWorX, what a
// hit means). So Day 1 teaches it as its own lesson, and js/cm-conflict-check.js walks it on John Doe's file, a check per
// step; the owner: "these per-step graders must NOT affect the final output". This proves:
// 1. the lesson: d1m1-cc is a lesson of Day 1, taught after Intake (d1m1-l1) and before the first activity, Open the
//    Matter (d1m1-open); its rules and its name-by-name table name every party by full legal name (John Doe, Robert Smith,
//    Kevin Alvarez, Margaret Doe) and the carriers, as the intake sheet and the Police Report do (case-file.md §2); its
//    slide copy, talking points and narration exist, and its slide is in the Day 1 video;
// 2. the walkthrough's own graders (window.CM_CONFLICT_CHECK): each step says right or not, and what is missing: a list
//    without the host driver, a last name alone, a nickname; a name not searched, not both ways round, or searched after
//    the matter was created; a result misread (a DOB match is unsure, so a hit); a Case Note without its date, a name, its
//    result or who cleared it; the ⚖ panel waved through. A right answer to every step passes every step;
// 3. the steps read in CaseWorX (worker-cms-file.js conflictStepsOf, action "conflictSteps"): a correct first note passes;
//    a note missing the host driver or who cleared it, a note under the trainee's own earlier notes, a ⚖ escalation not
//    cleared, and no matter at all each fail with what's missing; the API answers a trainee only, reads the CMS once, and
//    writes NOTHING to KV, while the graded CMS read (gradeCase, the d1-conflict item and its 5 points) and the day's
//    result are exactly the same before and after;
// 4. never scored: js/cm-conflict-check.js stores nothing and calls nothing that scores, submits or locks (no progress,
//    record, work log, localStorage, AI Grader, submit or Scorecard call), and the grading weights are unchanged.
// Usage: node .github/scripts/conflict-check-steps.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import { pathToFileURL } from 'node:url';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');

// ---------- 1. the lesson ----------
const win = {}; vm.runInNewContext(read('js/cm-case-flow-data.js'), { window: win });
const CF = win.CM_CASE_FLOW, blocks = {};
CF.days.forEach((d) => d.modules.forEach((m) => m.blocks.forEach((b) => { blocks[b.id] = b; })));
const cc = blocks['d1m1-cc'];
const PARTIES = ['John Doe', 'Robert Smith', 'Kevin Alvarez', 'Margaret Doe'], CARRIERS = ['Keystone Mutual', 'Harbor Point', 'Cardinal State Mutual'];
if (!cc || cc.kind !== 'lesson') fail('d1m1-cc, the Conflict Check lesson, is missing from js/cm-case-flow-data.js');
else {
  const day1 = CF.sequence.find((d) => d.n === 1), order = day1.phases.flatMap((p) => p.blocks);
  const at = order.indexOf('d1m1-cc'), firstAct = order.findIndex((id) => blocks[id] && blocks[id].kind === 'activity');
  if (at < 0) fail('the Conflict Check lesson is not taught on Day 1 (CF.sequence)');
  if (!(at > order.indexOf('d1m1-l1'))) fail('the Conflict Check lesson should follow the Intake lesson (d1m1-l1)');
  if (!(at < order.indexOf('d1m1-open')) || !(at < firstAct)) fail('the Conflict Check lesson should come before the matter is opened (d1m1-open) and before every activity');
  const said = [].concat(cc.tell.rules, cc.show.rows.flat()).join(' ');
  for (const p of PARTIES.concat(CARRIERS)) if (!said.includes(p)) fail(`the Conflict Check lesson doesn't name ${p} in its rules or its name-by-name table`);
  for (const w of [/Search cases/, /No files match/, /📝 New Intake/, /Case Note/, /⚖/, /hit/i, /unsure/i, /Atty\. Thorne/]) if (!w.test(said + ' ' + cc.tell.upl)) fail(`the Conflict Check lesson doesn't teach ${w}`);
  for (const p of ['Robert Smith', 'Kevin Alvarez', 'Margaret Doe']) if (!/Unit|intake|household|relative|driver/i.test(cc.show.rows.find((r) => r[0].includes(p)).slice(1).join(' '))) fail(`the table doesn't say why ${p} is searched`);
  if ((CF.discuss['d1m1-cc'] || []).length < 4) fail('the Conflict Check lesson needs its four paragraphs of discussion (CF.discuss)');
}
const slides = JSON.parse(read('build/case-flow/slides/d1.json')), scripts = JSON.parse(read('build/case-flow/scripts/d1.json')), theory = JSON.parse(read('build/case-flow/slides/theory-d1.json'));
if (!slides['d1m1-cc'] || !theory['d1m1-cc'] || !((scripts['d1m1-cc'] || {}).rules || {}).narration) fail('the Conflict Check lesson needs its slide copy, its 📖 Reference and its narration (build/case-flow)');
const v1 = JSON.parse(read('build/videoslide/day1.json')).video;
if (!(v1.drawn || []).some((x) => x.lesson === 'd1m1-cc')) fail('the Day 1 video should teach the Conflict Check slide (video.drawn)');
// the activity that opens the matter asks for it the same way
const open = blocks['d1m1-open'];
if (!/Search cases/.test(JSON.stringify(open)) || !/first Case Note/.test(JSON.stringify(open))) fail('Open the Matter (d1m1-open) should ask for the Conflict Check the lesson teaches: Search cases, then the first Case Note');

// ---------- 2. the walkthrough's graders ----------
const cw = {}; vm.runInNewContext(read('js/cm-conflict-check.js'), { window: cw });
const G = cw.CM_CONFLICT_CHECK;
if (!G) fail('js/cm-conflict-check.js should expose window.CM_CONFLICT_CHECK');
else {
  if (G.STEPS.length !== 6) fail(`the walkthrough should have six steps: ${G.STEPS.length}`);
  for (const p of PARTIES) if (!G.PEOPLE.some((x) => `${x.first} ${x.last}` === p)) fail(`the walkthrough doesn't check for ${p}`);
  const has = (r, re) => r.miss.some((m) => re.test(m));
  let r = G.gradeNames('John Doe\nRobert Smith\nKevin Alvarez\nMargaret Doe\nKeystone Mutual\nHarbor Point\nCardinal State Mutual');
  if (!r.ok) fail(`step 1: a full list should pass: ${JSON.stringify(r)}`);
  r = G.gradeNames('John Doe\nSmith\nBob Smith\nMargaret Doe');
  if (r.ok || !has(r, /host driver/) || !has(r, /“Smith” is one name/) || !has(r, /nickname/) || !r.notes.some((n) => /carriers/.test(n))) fail(`step 1 should say what's missing (the host driver, a last name alone, a nickname, the carriers): ${JSON.stringify(r)}`);
  if (has(r, /client/)) fail(`step 1: John Doe was listed: ${JSON.stringify(r.miss)}`);
  if (!G.gradeNames('Doe, John\nSMITH, Robert\nAlvarez, Kevin\nDoe, Margaret').ok) fail('step 1: names written last name first should count');
  const all = { 0: 'nomatch', 1: 'nomatch', 2: 'nomatch', 3: 'nomatch' };
  if (!G.gradeSearch({ res: all, both: true, first: true }).ok) fail('step 2: every name searched, both ways, first, should pass');
  r = G.gradeSearch({ res: { 0: 'nomatch', 1: 'nomatch', 2: 'none' }, both: false, first: false });
  if (r.ok || !has(r, /host driver.*: not searched/) || !has(r, /resident relative.*: not searched/) || !has(r, /both ways/) || !has(r, /before 📝 New Intake/)) fail(`step 2 should list what's missing: ${JSON.stringify(r)}`);
  const right = Object.fromEntries(G.READS.map((x, i) => [i, x.a]));
  if (!G.gradeRead(right).ok) fail('step 3: every result read right should pass');
  r = G.gradeRead(Object.assign({}, right, { 3: 'clear' }));
  if (r.ok || !has(r, /Result 4: Unsure, so treat it as a hit/)) fail(`step 3: a date-of-birth match read as clear should fail with why: ${JSON.stringify(r)}`);
  if (!['clear', 'notmatch', 'hit', 'unsure'].every((a) => G.READS.some((x) => x.a === a))) fail('step 3 should practise all four readings: clear, not a match, hit, unsure');
  const NOTE = 'Conflict Check run 02/09/2026, 12:40 p.m., before the matter was opened. Searched John Doe / Doe, John; Robert Smith / Smith, Robert; Kevin Alvarez / Alvarez, Kevin; Margaret Doe / Doe, Margaret; Keystone Mutual, Harbor Point, Cardinal State Mutual. Result: No files match on every name: clear. Run and cleared by Pat Lee, Case Manager.';
  if (!G.gradeNote(NOTE).ok) fail(`step 5: a full note should pass: ${JSON.stringify(G.gradeNote(NOTE))}`);
  r = G.gradeNote('Conflict check on John Doe, Robert Smith, Margaret Doe: clear.');
  if (r.ok || !has(r, /host driver/) || !has(r, /date/) || !has(r, /Who ran it/)) fail(`step 5 should say what the note is missing: ${JSON.stringify(r)}`);
  if (!G.gradePanel('none').ok || !G.gradePanel('escalate').ok || G.gradePanel('self').ok || G.gradePanel('').ok) fail('step 6: no panel and Escalate pass; waving a match through yourself does not');
}

// ---------- 3. the steps read in CaseWorX, and the day's score ----------
const M = await import(pathToFileURL(path.join(ROOT, 'worker-cms-file.js')).href);
const steps = (notes, caseId = 'LSH-2026-MVA-000123') => Object.fromEntries(M.conflictStepsOf({ notes }, { caseId }).map((s) => [s.id, s]));
const AUTO = { date: '02/09/2026', staff: 'Intake Specialist', text: 'New intake (Motor Vehicle Accident intake form) by pat. The full intake is on file: Profile → 📋 Intake form.' };
const CCN = { date: '02/09/2026', staff: 'Case Manager', text: 'Conflict Check run 02/09/2026 12:40 p.m. before the matter was opened: John Doe, Robert Smith, Kevin Alvarez, Margaret Doe and the carriers searched both ways round. No files match: clear. Run and cleared by Pat Lee.' };
let s = steps([AUTO, CCN, { date: '02/09/2026', text: 'Retainer and HIPAA signed 02/09/2026.' }]);
for (const k of ['open', 'names', 'record', 'first']) if (!s[k] || !s[k].ok) fail(`CaseWorX: a correct first Conflict Check note should pass "${k}": ${JSON.stringify(s[k])}`);
s = steps([AUTO, { date: '02/09/2026', text: 'Conflict check: John Doe, Robert Smith, Margaret Doe, no files match.' }]);
if (s.names.ok || !/host driver/.test(s.names.say) || s.record.ok || !/who ran it/.test(s.record.say)) fail(`CaseWorX: a note without the host driver or who cleared it should say so: ${JSON.stringify([s.names, s.record])}`);
s = steps([AUTO, { date: '02/09/2026', text: 'Called John Doe about his treatment.' }, CCN]);
if (s.first.ok || !/1 other note written above it/.test(s.first.say)) fail(`CaseWorX: a Conflict Check note under the trainee's own earlier note isn't first: ${JSON.stringify(s.first)}`);
s = steps([AUTO, CCN, { date: '02/08/2026', text: 'Left a message for the client.' }]);
if (s.first.ok || !/a note dated before it/.test(s.first.say)) fail(`CaseWorX: a note dated before the Conflict Check (the client called before it was run) should fail "first": ${JSON.stringify(s.first)}`);
s = steps([AUTO, CCN, { date: '02/09/2026', text: 'Conflict check: Robert Smith (At-Fault Driver) has the same name as the client on Ruth Kane\'s file. Decision: escalated to the attorney for a conflict review; nothing shared until it is cleared. — Pat' }]);
if (s.first.ok || !/escalated to the attorney/.test(s.first.say)) fail(`CaseWorX: a ⚖ escalation not yet cleared should hold the step: ${JSON.stringify(s.first)}`);
s = steps([], '');
if (s.open.ok || s.names.ok || s.record.ok || s.first.ok || !/📝 New Intake/.test(s.open.say)) fail(`CaseWorX: no matter and no note should fail every step: ${JSON.stringify(s)}`);

// the API: a trainee's own file, read once, nothing written; the graded read and the day's result unchanged
const store = new Map(); let puts = 0, gets = 0;
const kv = { get: async (k) => { gets++; return store.has(k) ? store.get(k) : null; }, put: async (k, v) => { puts++; store.set(k, String(v)); }, delete: async () => { puts++; } };
const D = { json: (o, st = 200) => new Response(JSON.stringify(o), { status: st }), kvOf: () => kv, listAll: async () => [] };
const prior = { v: 1, key: 'ann', pct: 40, days: [{ n: 1, pct: 40 }], at: '2026-02-09T18:00:00.000Z' };
store.set('trainee:ann', JSON.stringify({ approved: true, name: 'Ann Lee', firstName: 'Ann', lastName: 'Lee', batch: 'B1', caseFlow: { days: { 1: { id: 11, passed: false } } } }));
store.set('progress:ann', JSON.stringify({ data: { 'case-flow': { caseYear: 2026, modules: {} } } }));
store.set('cmsread:ann', JSON.stringify(prior));
const before = new Map(store);
const cmsCase = { id: 'c1', caseId: 'LSH-2026-MVA-000123', clientName: 'John Doe', fields: { clientName: 'John Doe', notes: [AUTO, CCN] } };
let cmsCalls = 0; const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => { cmsCalls++; const b = JSON.parse(init.body); return new Response(JSON.stringify({ success: true, at: Date.now(), results: b.trainees.map((t) => ({ key: t.key, found: true, username: 'ann', cases: [cmsCase] })) }), { status: 200 }); };
const env = { PORTAL_SSO_SECRET: 'test-secret-123', LSH_KV: {} };
const who = { key: 'ann', first: 'Ann', last: 'Lee', batch: 'B1', cf: { caseYear: 2026 }, closed: [], open: 1 };
const now = Date.parse('2026-02-10T12:00:00Z');
const g0 = JSON.stringify(M.gradeCase({ key: 'ann', found: true, cases: [cmsCase] }, who, now));
const RUB0 = JSON.stringify(M.RUBRIC.map((x) => [x.id, x.day, x.pts]));
try {
  const a = await (await M.cmsFileApi(env, D, { role: 't', id: 'ann' }, { action: 'conflictSteps' })).json();
  if (!Array.isArray(a.steps) || !a.steps.every((x) => x.ok)) fail(`the API should answer the trainee's own steps: ${JSON.stringify(a)}`);
  if (cmsCalls !== 1) fail(`one step check should read the CMS once: ${cmsCalls}`);
  const a2 = await (await M.cmsFileApi(env, D, { role: 't', id: 'ann' }, { action: 'conflictSteps' })).json();
  if (cmsCalls !== 1 || JSON.stringify(a2.steps) !== JSON.stringify(a.steps)) fail(`a second press within 15 s should not ask the CMS again: ${cmsCalls}`);
  const t = await (await M.cmsFileApi(env, D, { role: 'a', id: 'x' }, { action: 'conflictSteps' })).json();
  if (t.steps !== null) fail('the step checks read a trainee\'s own file only');
  const n = await (await M.cmsFileApi({ LSH_KV: {} }, D, { role: 't', id: 'bob' }, { action: 'conflictSteps' })).json();
  if (n.steps !== null || !n.why) fail(`a trainee CaseWorX can't be read for gets a reason, not steps: ${JSON.stringify(n)}`);
} finally { globalThis.fetch = realFetch; }
if (puts) fail(`the step checks wrote ${puts} time(s) to KV: they must never store anything`);
if (JSON.stringify([...store]) !== JSON.stringify([...before])) fail('the step checks changed what is stored (the CMS read, progress or the record)');
if (store.get('cmsread:ann') !== JSON.stringify(prior)) fail('the trainee\'s graded CMS read (cmsread:<id>) changed');
if (JSON.stringify(M.gradeCase({ key: 'ann', found: true, cases: [cmsCase] }, who, now)) !== g0) fail('the graded CMS read of the same file changed after the step checks');
if (JSON.stringify(M.RUBRIC.map((x) => [x.id, x.day, x.pts])) !== RUB0) fail('the CMS rubric changed');
const dc = M.RUBRIC.find((x) => x.id === 'd1-conflict');
if (!dc || dc.pts !== 5 || dc.day !== 1) fail(`the graded Conflict Check item stays d1-conflict, Day 1, 5 points: ${JSON.stringify(dc && [dc.id, dc.day, dc.pts])}`);

// ---------- 4. never scored ----------
const js = read('js/cm-conflict-check.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
const BANNED = ['localStorage', 'sessionStorage', 'indexedDB', 'registerPersonalKeys', 'saveProgress', 'saveState', 'persist', 'sharedSet', 'REC', 'runRubricEvaluation', 'cmAiGrader', 'aiGrade', 'workLog', 'logWork', 'scorecard', 'Scorecard', 'lockDay', 'markDone', 'complete(', '/api/progress', '/api/ai', '/api/record'];
if (/\bsubmit\w*\s*\(|submitDay|Submit for grading|\.submit\b/i.test(js)) fail('js/cm-conflict-check.js calls a submit: checking a step must never submit the day');
for (const w of BANNED) if (js.includes(w)) fail(`js/cm-conflict-check.js uses "${w}": the step checks must not store, submit, lock or score anything`);
// the shared per-step checks it registers with (js/cm-step-checks.js, the piece any activity can use) are held to the same:
// nothing stored, submitted, locked or scored, and no request of their own (a step's check brings its own read-only read)
const sc = read('js/cm-step-checks.js').replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1');
if (/\bsubmit\w*\s*\(|submitDay|Submit for grading|\.submit\b/i.test(sc)) fail('js/cm-step-checks.js calls a submit: checking a step must never submit');
for (const w of BANNED) if (sc.includes(w)) fail(`js/cm-step-checks.js uses "${w}": the step checks must not store, submit, lock or score anything`);
if (/\bfetch\s*\(|XMLHttpRequest|sendBeacon/.test(sc)) fail('js/cm-step-checks.js makes a request: the shared panel sends nothing (a step\'s check brings its own read-only read)');
if (!/cmStepChecks\.register\(IDS, SPEC\)/.test(js) || !/CM_STEP_CHECKS/.test(js)) fail('js/cm-conflict-check.js should register its steps with js/cm-step-checks.js (cmStepChecks.register, or the CM_STEP_CHECKS queue before it loads)');
{ const ix = read('index.html'), a = ix.indexOf('<script src="/js/cm-step-checks.js"></script>'), b = ix.indexOf('<script src="/js/cm-conflict-check.js"></script>');
  if (a < 0 || b < 0) fail('index.html should load js/cm-step-checks.js and js/cm-conflict-check.js'); }
{ const sw = {}; vm.runInNewContext(read('js/cm-conflict-check.js'), { window: sw });
  if (sw.CM_STEP_CHECKS && sw.CM_STEP_CHECKS.length) fail('outside a page js/cm-conflict-check.js should queue nothing (it registers only where the Case Flow runs)'); }
const posts = js.match(/fetch\(\s*"([^"]+)"/g) || [];
if (posts.length !== 1 || !/\/api\/cms-file/.test(posts[0]) || !/action: "conflictSteps"/.test(js)) fail(`js/cm-conflict-check.js should call only /api/cms-file's read-only "conflictSteps": ${posts}`);
// the rubric weights of the lessons and activities around it are untouched: d1m1-open's and the KC's rows still sum as they did
const sum = (b, k) => (b && b.rubric && b.rubric[k] || []).reduce((a, r) => a + r[1], 0);
for (const id of ['d1m1-open', 'd1m1-l1', 'd1m1-cc']) { const b = blocks[id]; if (b && (sum(b, 'ai') !== 60 || sum(b, 'trainer') !== 40)) fail(`${id}'s rubric should stay AI 60 / trainer 40: ${sum(b, 'ai')} / ${sum(b, 'trainer')}`); }
const openRow = ((blocks['d1m1-open'].rubric || {}).ai || []).find((r) => r[0] === 'Conflict Check first');
// 20 since the owner's Day 1 trim moved the coverage stack (10) to Day 2 and split it 5/5 onto this row and Matter set-up;
// the step checks themselves add no row and no points
if (!openRow || openRow[1] !== 20) fail(`Open the Matter's "Conflict Check first" row should be 20 points (15 + 5 from the moved coverage stack): ${JSON.stringify(openRow)}`);

if (failures.length) { console.log(`✗ the Conflict Check lesson and walkthrough (${failures.length}):\n  ` + failures.join('\n  ')); process.exit(1); }
console.log(`🧭 The Conflict Check: Day 1 teaches it as its own lesson (d1m1-cc) after Intake and before the matter is opened, naming ${PARTIES.join(', ')} and the carriers; its walkthrough grades each of its six steps and says what's missing; the CaseWorX steps read the trainee's own file once, store nothing, and the graded CMS read, d1-conflict's 5 points and every rubric weight are unchanged.`);
