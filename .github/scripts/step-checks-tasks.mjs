// @check node — ✔ Step checks on every practical activity (Days 1–5): each activity in the Case Flow sequence has one checked step per Your Task step, every step a real check or a marked self-check, its graders say right or what's missing, and nothing in it stores, submits, scores or calls out beyond the existing read-only CMS read
// The owner: "extend per-step checks to every task." js/cm-step-checks-tasks.js registers a panel (js/cm-step-checks.js)
// on every activity of CM_CASE_FLOW.sequence except Open the Matter, which keeps the Conflict Check walkthrough. This proves:
// 1. coverage: every practical activity in the data (blocks of kind "activity" in the sequence) has steps, one for each of
//    its Your Task steps (CM_CF_SLIDES[id].steps), and nothing is registered that isn't one;
// 2. every step has a label and at least one part; every part is a known kind; a self-check says what to look for; the
//    evidence each part reads exists (the CMS read's RUBRIC item, the call, the Net Sheet stage and cell, the activity's
//    documents, audit, records screen, Service Confirmation or Notes & Action Plan email);
// 3. the graders: an empty draft never passes; sample drafts, right and wrong, are told right or what's missing; figures
//    and dates are checked against the case;
// 4. feedback only: the file writes no storage or record, submits, grades or scores nothing, and makes one network request
//    only: the Worker's /api/cms-file action "mine" WITHOUT refresh, whose branch in worker-cms-file.js reads the last
//    result and writes nothing unless refresh is asked; its <script> tag carries no ?v=.
// Usage: node .github/scripts/step-checks-tasks.mjs
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const ROOT = process.cwd(), failures = []; const fail = (m) => failures.push(m);
const read = (f) => fs.readFileSync(path.join(ROOT, f), 'utf8');
const win = {}; const ctx = vm.createContext({ window: win });
for (const f of ['js/cm-case-flow-data.js', 'js/cm-case-flow-slides.js', 'js/cm-case-flow-sim.js', 'js/cm-case-flow-exhibits.js', 'js/cm-case-flow-docs.js', 'js/cm-step-checks-tasks.js']) vm.runInContext(read(f), ctx, { filename: f });
const CF = win.CM_CASE_FLOW, SL = win.CM_CF_SLIDES, SIM = win.CM_CF_SIM, EX = win.CM_CF_EXHIBITS, PK = win.CM_CF_DOC_PACKETS, T = win.CM_STEP_TASKS;
if (!T) { console.error('✗ js/cm-step-checks-tasks.js should expose window.CM_STEP_TASKS'); process.exit(1); }
const blocks = {}; CF.days.forEach((d) => d.modules.forEach((m) => m.blocks.forEach((b) => { blocks[b.id] = b; })));

// ---------- 1. coverage ----------
const DONE = new Set(['d1m1-open']);   // the Conflict Check walkthrough's (js/cm-conflict-check.js)
const acts = [];
CF.sequence.forEach((d) => (d.phases || []).forEach((p) => (p.blocks || []).forEach((id) => { if (blocks[id] && blocks[id].kind === 'activity' && !DONE.has(id)) acts.push([d.n, id]); })));
if (acts.length < 25) fail(`only ${acts.length} practical activities found in the sequence`);
for (const [, id] of acts) if (!T.SPEC[id]) fail(`${id} (${blocks[id].title}) has no step checks`);
for (const id of Object.keys(T.SPEC)) if (!acts.some((a) => a[1] === id)) fail(`${id} has step checks but isn't a practical activity of the sequence`);

// ---------- 2. every step ----------
const RUBRIC = new Set([...read('worker-cms-file.js').matchAll(/\bit\("([a-z0-9-]+)", [1-5],/g)].map((m) => m[1]));
const STAGES = { final: ['L7', 'L11', 'L20', 'L26', 'L30', 'L44', 'D61', 'I61', 'L52'], bi: ['L7', 'L11'], um: ['L7', 'L11'], liens: ['I26', 'I44', 'L30', 'L26', 'L44', 'D61', 'I61'] };
let steps = 0, auto = 0, self = 0;
function part(id, i, p, where) {
  const k = T.kindOf(p), at = `${id} step ${i + 1}${where}`;
  if (!k) return fail(`${at}: a part of unknown kind ${JSON.stringify(Object.keys(p))}`);
  if (k === 'any') { if (!Array.isArray(p.any) || p.any.length < 2) fail(`${at}: "any" needs two parts or more`); p.any.forEach((q, j) => part(id, i, q, `${where} any ${j + 1}`)); return; }
  if (k === 'self' && !(typeof p.self === 'string' && p.self.length > 20)) fail(`${at}: a self-check should say what to look for`);
  if (k === 'cms') { if (!p.cms.length) fail(`${at}: a CMS part with no item`); p.cms.forEach((x) => { if (!RUBRIC.has(x)) fail(`${at}: "${x}" is not an item the CMS read grades (worker-cms-file.js RUBRIC)`); }); }
  if (k === 'call' && !SIM.calls[id]) fail(`${at}: checks a call, but ${id} has none in the Call Simulator`);
  if (k === 'net' && !(STAGES[p.net] && p.cells.length && p.cells.every((c) => STAGES[p.net].includes(c)))) fail(`${at}: Net Sheet stage ${p.net} doesn't check ${p.cells}`);
  if (k === 'driveDay' && !(p.driveDay >= 2 && p.driveDay <= 5)) fail(`${at}: drive day ${p.driveDay}`);
  if (k === 'driveDay' && p.docs) p.docs.forEach((d) => { if (!win.CM_CF_DOCS.some((x) => x.id === d)) fail(`${at}: no document ${d}`); });
  if (k === 'drive' && !['linked', 'built', 'check', 'drill'].includes(p.drive)) fail(`${at}: drive "${p.drive}"`);
  if (k === 'filed' && !(PK[id] || []).length) fail(`${at}: ${id} lists no documents to file (CM_CF_DOC_PACKETS)`);
  if (k === 'audit' && !EX.audits[id]) fail(`${at}: ${id} has no document audit`);
  if (k === 'amend' && !EX.amendments[id]) fail(`${at}: ${id} has no records screen`);
  if (k === 'svc' && !EX.emails[id]) fail(`${at}: ${id} has no Service Confirmation email`);
  if (k === 'npMail' && !((EX.notes[id] || {}).emails || []).some((e) => e.id === p.npMail)) fail(`${at}: ${id} has no Notes & Action Plan email "${p.npMail}"`);
  if (k === 'draft') {
    if (!p.what || !(p.need || p.order || p.lines)) fail(`${at}: a draft says what it is and what it must hold`);
    if (T.gradeDraft(p, '').ok) fail(`${at}: an empty draft passes`);
    if (T.gradeDraft(p, 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation').ok) fail(`${at}: a draft of nonsense passes`);
  }
  if (k === 'nums') p.nums.forEach((f) => { if (!f.label || !f.why || !(typeof f.want === 'number' || f.date)) fail(`${at}: a figure needs its label, its hint and what the file gives`);
    if (T.gradeNums({ nums: [f] }, { 0: '' }).ok) fail(`${at}: an empty figure passes`); });
}
for (const [n, id] of acts) {
  const spec = T.SPEC[id]; if (!spec) continue;
  const yt = (SL[id] || {}).steps || [];
  if (spec.length !== yt.length) fail(`${id}: ${spec.length} step checks for ${yt.length} Your Task steps (one each, in order)`);
  spec.forEach((st, i) => {
    steps++; if (T.isSelf(st)) self++; else auto++;
    if (!st.label || st.label.length < 8) fail(`${id} step ${i + 1}: no label`);
    if (!Array.isArray(st.parts) || !st.parts.length) fail(`${id} step ${i + 1}: no check`);
    (st.parts || []).forEach((p) => part(id, i, p, ''));
  });
}
if (self > steps / 4) fail(`${self} of ${steps} steps are self-checks only: most steps should be checked against real evidence`);

// ---------- 3. the graders on sample drafts ----------
const step = (id, i) => T.SPEC[id][i];
const draftOf = (id, i, j = 0) => { const st = step(id, i), ps = st.parts.flatMap((p) => p.any || [p]); return ps.filter((p) => T.kindOf(p) === 'draft')[j]; };
const ok = (id, i, text, j) => T.gradeDraft(draftOf(id, i, j), text);
const want = (r, re, what) => { if (r.ok || !r.miss.some((m) => re.test(m))) fail(`${what}: ${JSON.stringify(r.miss)}`); };
let r = ok('d1m3-a1', 0, 'Dear Ms. Whitfield, this firm represents John Doe in his claim from the collision. Please direct all contact, including any request for a Recorded Statement, through the firm and do not contact him directly. Thank you.');
if (!r.ok) fail(`d1m3-a1: a right email to Dana Whitfield should pass: ${JSON.stringify(r.miss)}`);
want(ok('d1m3-a1', 0, 'Dear Ms. Whitfield, this firm represents John Doe. Please direct all contact through the firm. He hurt his neck and is in treatment at urgent care.'), /injuries|Recorded Statement/, 'd1m3-a1: an email that mentions his injuries and forgets the Recorded Statement should say so');
r = ok('d2m2-a2', 0, 'Privileged and confidential. Goal: re-engage John and restore his care. Intervention: call 04/17, safety first, his pace. Response: "I froze at that corner and I just stopped answering," he said. Plan: evening visits 04/21 and 04/23, Margaret drives a route around the corner; Atty. Thorne told today.');
if (!r.ok) fail(`d2m2-a2: a right GIRP note should pass: ${JSON.stringify(r.miss)}`);
want(ok('d2m2-a2', 0, 'Privileged note of the call today. Goal: re-engage him in care. Intervention: called him and listened at his pace. Response: he has PTSD and depression, so I told him he should see a counselor about it. Plan: visits next week, Atty. Thorne told.'), /label or diagnosis/, 'd2m2-a2: a note with a diagnosis should be told to take it out');
r = ok('d3m1-a1', 2, 'Demand letter\nExhibit index\nA Police Report RPD-26-018842\nB Witness statement Ruth Calloway\nC Doorbell video\nD Photos of liability\nE Medical records and bills\nF MRI report\nG Causation Letter\nH Wage verification\nI Gap Explanation Record\nJ Dec Page');
if (!r.ok) fail(`d3m1-a1: the packet in order should pass: ${JSON.stringify(r.miss)}`);
want(ok('d3m1-a1', 2, 'Demand letter\nExhibit index\nMedical records and bills\nPolice Report\nWitness\nMRI\nCausation Letter\nWages\nGap Record\nDec Page'), /Out of order/, 'd3m1-a1: records before liability should be out of order');
r = ok('d2m4-a2', 2, 'Serve the time-limited BI demand: owner CM, by 07/20/2026\nGap documentation leads the package: owner Atty. Thorne, 07/15/2026\nUM consent requests on tender: owner CM, 08/12/2026');
if (!r.ok) fail(`d2m4-a2: tasks with owners and dates should pass: ${JSON.stringify(r.miss)}`);
want(ok('d2m4-a2', 2, 'Serve the demand: owner CM, 07/20/2026\nGap documentation leads the package\nUM consents: 08/12/2026\nI propose we ask $15,000 at the demand'), /Line 2: a date|demand figure/, 'd2m4-a2: a task without a date and a proposed figure should be named');
r = ok('d5m4-a2', 1, 'A Skip-Trace on John Doe is not justified yet. Day 1 criteria: the channel ladder ran (two calls, email, text, then Margaret Doe); the letter went by certified mail and email; but the response deadline had not expired: Margaret reached him on 02/03/2027, the response date.');
if (!r.ok) fail(`d5m4-a2: the three criteria tested should pass: ${JSON.stringify(r.miss)}`);
want(ok('d5m4-a2', 1, 'We should run a skip trace on John now. He has not answered our calls for weeks and we cannot find him anywhere at all, so the investigator should start today and find his new address before the deposition.'), /certified mail|conclusion/, 'd5m4-a2: a note that skips the criteria should say what is missing');
r = ok('d4m4-a2', 0, '1. Crescent certification, hard date 05/28/2027: decision needed on the subpoena route?\n2. Dr. Reyes back 06/01/2027: which option do you approve?\n3. Arbitrator logistics, exchange 06/02/2027: approve Rung 3?');
if (!r.ok) fail(`d4m4-a2: a report nearest date first with an ask on each should pass: ${JSON.stringify(r.miss)}`);
want(ok('d4m4-a2', 0, '1. Arbitrator logistics, exchange 06/02/2027: approve Rung 3?\n2. Crescent certification, hard date 05/28/2027: decision needed on the subpoena route?\n3. Dr. Reyes back 06/01/2027: which option do you approve?'), /nearest hard date first/, 'd4m4-a2: a report out of date order should say so');
// figures and dates
const nums = step('d3m4-a1', 2).parts.find((p) => p.nums);
if (!T.gradeNums(nums, { 0: '$121.69', 1: '310.00', 2: '1,145' }).ok) fail('d3m4-a1: the right Stream 1 shares should pass');
r = T.gradeNums(nums, { 0: '121.68', 1: '310', 2: '' }); if (r.ok || r.miss.length !== 2) fail(`d3m4-a1: a wrong share and an empty one should both be named: ${JSON.stringify(r.miss)}`);
if (r.miss.some((m) => /121\.69|1,?145/.test(m))) fail(`d3m4-a1: the feedback should not give the answer: ${JSON.stringify(r.miss)}`);
const aud = step('d4m4-a2', 1).parts.find((p) => p.nums);
if (!T.gradeNums(aud, { 0: '05/28/2027' }).ok || T.gradeNums(aud, { 0: '05/31/2027' }).ok) fail('d4m4-a2: the 48-hour audit date: 05/28/2027 passes, 05/31/2027 (Memorial Day) does not');

// ---------- 4. feedback only ----------
const src = read('js/cm-step-checks-tasks.js'), code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:"'`\\])\/\/[^\n]*/g, '$1');
const BAD = [[/\b(storeSet|setItem|removeItem|persist|logWork|runRubricEvaluation|auditHandIn|svSend|npSend|npPlan|npTx|amSend|amScreen|labGate|trainerSave)\s*\(/, 'a write or a hand-in'],
  [/cmAiGrader|cmSubmitWhole|\bsubmit\w*\s*\(/, 'the AI Grader or a submit'], [/XMLHttpRequest|sendBeacon|WebSocket|EventSource|navigator\.\w+\(/, 'another network channel'],
  [/(?<!(?:const|let|var)\s)\b(REC|record\(\)|state\.(progress|practiceProgress|submissions|docFiling|notes))(\.\w+|\[[^\]]+\])*\s*(=[^=>]|\+\+|--|\.push\(|\.splice\()/, 'a change to the record or progress'],
  [/\.(score|scores|grade|weight|weights|pts)\s*=[^=]/, 'a score or a weight']];
for (const [re, what] of BAD) { const m = code.match(re); if (m) fail(`js/cm-step-checks-tasks.js should hold no ${what}: "${m[0]}"`); }
const fetches = [...code.matchAll(/\bfetch\s*\(([^)]*)\)?/g)];
if (fetches.length !== 1 || !/"\/api\/cms-file"/.test(fetches[0][1])) fail(`js/cm-step-checks-tasks.js should make one request only, the CMS read: ${fetches.map((f) => f[0].slice(0, 60)).join(' | ')}`);
if (!/JSON\.stringify\(\{action: "mine"\}\)/.test(code) || /refresh/.test(code)) fail('the CMS read should be action "mine" without refresh (a read of the last result that stores nothing)');
const wk = read('worker-cms-file.js'), mine = wk.slice(wk.indexOf('if (action === "mine")'), wk.indexOf('if (tok.role !== "a")', wk.indexOf('if (action === "mine")')));
if (!mine || !/if \(b\.refresh &&/.test(mine) || /kv\.put|writeJson/.test(mine.replace(/if \(b\.refresh[\s\S]*?\n {4}\}/, ''))) fail('worker-cms-file.js: action "mine" should read without writing unless refresh is asked');
const html = read('index.html');
if (!/<script src="\/js\/cm-step-checks\.js"><\/script>[\s\S]{0,400}<script src="\/js\/cm-step-checks-tasks\.js"><\/script>/.test(html)) fail('index.html should load js/cm-step-checks-tasks.js after js/cm-step-checks.js, with no ?v=');
for (const f of fs.readdirSync(path.join(ROOT, 'js'))) if (f !== 'cm-step-checks-tasks.js' && /CM_STEP_TASKS/.test(read('js/' + f))) fail(`js/${f} reads CM_STEP_TASKS: the step checks are feedback, read by nothing that grades`);

const per = {}; for (const [n, id] of acts) { const s = T.SPEC[id] || []; per[n] = per[n] || [0, 0, 0]; per[n][0]++; s.forEach((st) => { per[n][T.isSelf(st) ? 2 : 1]++; }); }
if (failures.length) { console.error(failures.map((f) => '✗ ' + f).join('\n')); process.exit(1); }
console.log(`✓ ${acts.length} practical activities, ${steps} steps: ${auto} checked against evidence, ${self} self-checks only (${Object.entries(per).map(([n, x]) => `Day ${n}: ${x[0]} activities, ${x[1]} checked, ${x[2]} self`).join('; ')}); nothing stored, submitted or scored`);
