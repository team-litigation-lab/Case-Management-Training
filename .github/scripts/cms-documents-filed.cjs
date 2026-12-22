// @check node — 📤 Documents filed on the 🏅 Scorecard's 🗂 CMS Grading (js/cm-cms-read.js, js/cm-grade-cards.js) lists the day's case documents alone, each by its name, and an activity's score never counts in it
// Once a trainee's file is read from the CMS, the activities are graded by the AI Grader under 🧪 and counted there once.
// An activity worked in the CMS's Doc Hub has its Check Your Work items in the same area as the documents: they used to
// stay in "Documents filed", as rows with no name, and their score counted a second time. Checks, for a trainer and for
// the trainee, with a stubbed read of every day:
//  1. the rows under "📤 Documents filed" are the day's documents, no more and no fewer, and every row of the card has a name
//  2. with every document filed first time, activities the AI Grader scored 40 leave "Documents filed" at 100
// Usage: node .github/scripts/cms-documents-filed.cjs
const path = require('path');
const ROOT = process.cwd();
global.window = global;
global.addEventListener = () => {};
global.document = { createElement: () => ({}), head: { appendChild() {} } };
for (const f of ['js/cm-case-flow-data.js', 'js/cm-case-flow-slides.js', 'js/cm-case-flow-docs.js']) require(path.join(ROOT, f));
global.DAYS = (window.CM_CASE_FLOW.sequence || []).map(s => ({ id: 'cf-day-' + s.n, title: 'Case Flow Day ' + s.n, cf: { n: s.n }, lessons: [] }));
global.state = { isAdmin: true, view: '' };
for (const f of ['js/cm-cms-file.js', 'js/cm-cms-read.js', 'js/cm-grade-cards.js']) require(path.join(ROOT, f));
const failures = [], ID = 't1', P = cmCmsFile.plan().days, nums = DAYS.map(d => d.cf.n);
const read = { status: 'graded', caseId: 'LSH-2026-MVA-000001', days: nums.map(n => ({ n, pct: 100, due: 5, earned: 5, closed: false,
  items: [{ area: 'ins', name: 'The BI limit', hint: 'The BI limit to check', screen: 'Insurance', pts: 5, earned: 5, pct: 100, note: 'Right' }] })) };
const as = me => { Object.assign(state, me ? { isAdmin: false, traineeId: ID } : { isAdmin: true, traineeId: undefined });
  Object.assign(cmCmsRead.state, { at: Date.now(), res: { [ID]: read }, mine: read, mineAt: Date.now() }); };
const filing = {}; Object.values(P).forEach(d => d.docs.forEach(x => { filing[x.id] = { filed: true, attempts: 1, name: x.title, category: x.cms }; }));
const low = {}; Object.values(P).forEach(d => d.acts.forEach(a => { low[a.id] = { score: 40 }; }));
const who = (data) => ({ rec: { id: ID, dayProgress: {} }, cf: { days: {} }, fb: {}, data });
let shown = 0;
for (const me of [false, true]) {
  as(me); const say = me ? 'the trainee' : 'a trainer';
  for (const k of cmGradeCards.cards(who({}), me).cms) {
    const at = k.rows.findIndex(r => r.head && /Documents filed/.test(r.head)), rows = at < 0 ? [] : k.rows.slice(at + 1);
    const want = P[k.day].docs.filter(x => !x.old).map(x => x.title).sort(), got = rows.map(r => r.crit).sort(); shown += got.length;
    const blank = k.rows.filter(r => !r.head && !String(r.crit || '').trim()).length;
    if (blank) failures.push(`${say}, Day ${k.day}: ${blank} rows have no name`);
    if (JSON.stringify(got) !== JSON.stringify(want)) failures.push(`${say}, Day ${k.day}: "Documents filed" has ${got.length} rows for ${want.length} documents`);
  }
  for (const d of cmCmsFile.compute(who({ 'doc-filing': filing, 'cf-ai-grades': { blocks: low } })).days) {
    const docs = d.areas.find(a => a.a.id === 'docs');
    if (docs && docs.pct !== 100) failures.push(`${say}, Day ${d.n}: every document filed first time, activities scored 40, and "Documents filed" reads ${docs.pct}%, not 100%`);
  }
}
if (!shown) failures.push('no document is listed under "Documents filed" on any day');
if (failures.length) { console.error(failures.map(f => '✗ ' + f).join('\n')); process.exit(1); }
console.log(`Documents filed: ${shown / 2} documents over ${nums.length} days, each by its name, and no activity's score in it.`);
